// Motor de crafting: valida requisitos, mantém a fila de produção por
// estação (com slots paralelos), consome insumos/combustível ao adicionar a
// tarefa e entrega os resultados + desgasta ferramentas ao concluir.
//
// Toda tarefa nova entra sempre na fila (status "pending"). Assim que a
// estação tiver um slot livre, o motor promove a tarefa mais antiga da fila
// daquela estação para "active" e o cronômetro começa a contar — ou seja,
// uma tarefa nunca roda ao mesmo tempo que a anterior na mesma estação além
// da capacidade de slots paralelos da estação (a maioria tem só 1 slot, então
// na prática é sempre sequencial: a próxima só começa quando a atual acaba).
let jobCounter = 0;

/** Máximo de tarefas (1 ativa + as que esperam) permitidas por estação ao mesmo tempo. */
const MAX_QUEUE_PER_STATION = 6;

export class CraftingEngine {
  constructor(dataStore, gameState) {
    this.data = dataStore;
    this.state = gameState;
    /** @type {Array<Job>} inclui tarefas "pending" (na fila) e "active" (rodando) */
    this.jobs = [];
    /** @type {Array<{recipeId: string, remainingCount: number}>} passos do plano do Módulo de Automação ainda não iniciados (aguardando dependências) */
    this.pendingAutomationSteps = [];
    this.listeners = new Set();
    /** @type {Set<(job: Job, recipe: Recipe) => void>} avisados quando uma receita termina em tempo real (não durante o catch-up offline) */
    this.jobCompleteListeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn();
  }

  /** Registrado pela UI (ex: notificações do navegador) para ser avisado a cada receita concluída em tempo real. */
  onJobComplete(fn) {
    this.jobCompleteListeners.add(fn);
    return () => this.jobCompleteListeners.delete(fn);
  }

  _emitJobComplete(job, recipe) {
    for (const fn of this.jobCompleteListeners) fn(job, recipe);
  }

  /** Gera um id de job novo e único (usado ao iniciar um craft e ao restaurar um save). */
  generateJobId() {
    jobCounter += 1;
    return `job_${jobCounter}`;
  }

  /** Quantos slots da estação estão ocupados por tarefas já em execução (não conta a fila de espera). */
  activeJobsForStation(stationId) {
    return this.jobs.filter((j) => j.station === stationId && j.status === "active").length;
  }

  /** Quantas tarefas estão esperando (na fila) por aquela estação. */
  pendingJobsForStation(stationId) {
    return this.jobs.filter((j) => j.station === stationId && j.status === "pending").length;
  }

  /** Total de tarefas (ativa + na fila) para uma estação, incluindo as isentas do limite (do Módulo de Automação). Uso: exibição. */
  totalJobsForStation(stationId) {
    return this.jobs.filter((j) => j.station === stationId).length;
  }

  /** Tarefas "normais" (não isentas) numa estação — é contra isso que o limite de fila vale. */
  regularJobsForStation(stationId) {
    return this.jobs.filter((j) => j.station === stationId && !j.exempt).length;
  }

  get maxQueuePerStation() {
    return MAX_QUEUE_PER_STATION;
  }

  /** Limite de fila válido agora, já somando o bônus de qualquer Catalisador de Produção ativo. */
  effectiveMaxQueuePerStation() {
    return MAX_QUEUE_PER_STATION + this.state.getActiveBoostAmount("queue_boost");
  }

  /**
   * Cada estação processa exatamente 1 tarefa por vez, sempre — mesmo que
   * `parallelSlots` nos dados declare mais de um slot. Isso garante que uma
   * tarefa nova nunca rode ao mesmo tempo que a atual: ela sempre entra na
   * fila e só começa quando a tarefa em andamento naquela estação terminar.
   */
  stationHasFreeSlot(stationId) {
    return this.activeJobsForStation(stationId) < 1;
  }

  /**
   * Retorna { ok, reasons[] } com o que falta para a receita poder ser
   * adicionada (estação construída, ferramentas, insumos, combustível, fila
   * não cheia). Estação ocupada (mas com espaço na fila) NÃO é motivo de
   * falha — a tarefa simplesmente entra na fila e espera a vez dela.
   *
   * `opts.ignoreQueueCap` pula a checagem de fila cheia — usado apenas pelo
   * Módulo de Automação, o único item permitido a extrapolar o limite de 6.
   */
  checkRequirements(recipeId, opts = {}) {
    const recipe = this.data.getRecipe(recipeId);
    const reasons = [];
    if (!recipe) return { ok: false, reasons: ["Receita desconhecida"] };

    if (!this.state.isStationBuilt(recipe.station)) {
      const st = this.data.getStation(recipe.station);
      reasons.push(`Requer estação: ${st ? st.name : recipe.station}`);
    } else if (!opts.ignoreQueueCap) {
      const max = this.effectiveMaxQueuePerStation();
      if (this.regularJobsForStation(recipe.station) >= max) {
        const st = this.data.getStation(recipe.station);
        reasons.push(`Fila cheia (${max}/${max}) em ${st ? st.name : recipe.station}`);
      }
    }

    for (const toolId of recipe.tools) {
      if (!this.state.hasUsableTool(toolId)) {
        const item = this.data.getItem(toolId);
        reasons.push(`Requer ferramenta: ${item ? item.name : toolId}`);
      }
    }

    for (const input of recipe.inputs) {
      if (!this.state.hasQty(input.item, input.qty)) {
        const item = this.data.getItem(input.item);
        const have = this.state.getQty(input.item);
        reasons.push(`Falta ${input.item}: precisa ${input.qty}x ${item ? item.name : input.item} (tem ${have})`);
      }
    }

    for (const fuel of recipe.fuel) {
      if (!this.state.hasQty(fuel.item, fuel.qty)) {
        const item = this.data.getItem(fuel.item);
        const have = this.state.getQty(fuel.item);
        reasons.push(`Falta combustível: precisa ${fuel.qty}x ${item ? item.name : fuel.item} (tem ${have})`);
      }
    }

    return { ok: reasons.length === 0, reasons };
  }

  /**
   * `opts.exemptFromQueueCap` marca o job como isento do limite de fila (usado
   * pelo plano do Módulo de Automação). `opts.timeMultiplier` multiplica o
   * tempo normal da receita (usado pelo Coletor Automático, cujas coletas
   * demoram bem mais que fazer à mão).
   */
  startCraft(recipeId, opts = {}) {
    const { ok, reasons } = this.checkRequirements(recipeId, { ignoreQueueCap: opts.exemptFromQueueCap });
    if (!ok) return { ok: false, reasons };
    const recipe = this.data.getRecipe(recipeId);

    for (const input of recipe.inputs) this.state.removeItem(input.item, input.qty);
    for (const fuel of recipe.fuel) this.state.removeItem(fuel.item, fuel.qty);

    const startsNow = this.stationHasFreeSlot(recipe.station);
    const job = {
      id: this.generateJobId(),
      recipeId,
      station: recipe.station,
      totalTimeMs: recipe.time * 1000 * (opts.timeMultiplier || 1),
      elapsedMs: 0,
      status: startsNow ? "active" : "pending",
      done: false,
      exempt: !!opts.exemptFromQueueCap,
    };
    this.jobs.push(job);
    this.state.addLog(startsNow ? `Iniciado: ${recipe.name}` : `Adicionado à fila: ${recipe.name}`);
    this._emit();
    return { ok: true, job, queued: !startsNow };
  }

  /**
   * Consome 1 carga de um Catalisador de Produção (item consumível com
   * `consumable.effect === "queue_boost"`) e aplica o bônus temporário de
   * fila que ele concede. Some do inventário sozinho depois de 3 usos.
   */
  useProductionCatalyst(itemId) {
    const item = this.data.getItem(itemId);
    if (!item || !item.consumable || item.consumable.effect !== "queue_boost") {
      return { ok: false, reasons: ["Este item não é um catalisador de produção."] };
    }
    if (!this.state.hasConsumableCharge(itemId)) {
      return { ok: false, reasons: ["Sem cargas restantes desse catalisador."] };
    }
    const { boostAmount, durationMs } = item.consumable;
    this.state.useConsumableCharge(itemId);
    this.state.addActiveBoost("queue_boost", boostAmount, durationMs);
    this.state.addLog(`Usado: ${item.name} — fila de todas as estações +${boostAmount} por ${Math.round(durationMs / 60000)} min.`);
    this._emit();
    return { ok: true };
  }

  /**
   * Escolhe a melhor receita para produzir `itemId` quando o planejador
   * precisa repor um insumo em falta: evita receitas "auto-referentes" (que
   * também consomem o próprio item, como "Ordenhar Vaca" que precisa de
   * `cow_raised` para produzir mais `cow_raised`) sempre que houver
   * alternativa, prefere estações já construídas, tier mais baixo e menos
   * insumos — a mesma lógica que usei pra testar o jogo automaticamente.
   */
  _pickBestRecipeForItem(itemId) {
    const options = this.data.getRecipesProducing(itemId);
    const nonSelfReferencing = options.filter((r) => !r.inputs.some((i) => i.item === itemId));
    const candidates = nonSelfReferencing.length ? nonSelfReferencing : options;
    if (!candidates.length) return null;
    const stationCost = (r) => (r.station === "hand" || this.state.isStationBuilt(r.station) ? 0 : 1);
    return [...candidates].sort(
      (a, b) => stationCost(a) - stationCost(b) || a.tier - b.tier || a.inputs.length - b.inputs.length
    )[0];
  }

  /**
   * Monta um plano de produção resolvendo dependências recursivamente: se
   * faltar um insumo, procura como produzi-lo a partir do que já existe no
   * inventário (e assim por diante, recursivamente), incluindo construir
   * estações e obter ferramentas que faltem. Não executa nada — só devolve
   * a lista de passos (`{ recipeId, count }`, em ordem de dependência) que
   * `useAutomationModule` depois vai tentando iniciar conforme os recursos
   * ficam disponíveis. Simula um inventário "virtual" pra não mexer no
   * estado real durante o planejamento.
   *
   * `maxDepth` limita quantos níveis de insumo faltante o plano pode resolver
   * (a receita alvo em si não conta como nível; seus insumos diretos que
   * precisam ser craftados são o nível 1, os insumos desses são o nível 2,
   * etc). Módulos mais baratos usam um `maxDepth` baixo; o padrão é
   * ilimitado.
   */
  planProduction(targetRecipeId, times, maxDepth = Infinity) {
    const recipe = this.data.getRecipe(targetRecipeId);
    if (!recipe) return { ok: false, reasons: ["Receita desconhecida"], steps: [] };

    const virtualQty = new Map(this.state.inventory);
    const getVQty = (id) => virtualQty.get(id) || 0;
    const steps = [];
    let stepBudget = 3000;
    let failReason = null;

    const ensureRecipeRuns = (r, timesToRun, visiting, depth) => {
      if (stepBudget <= 0) {
        failReason = failReason || "A cadeia necessária para automatizar essa receita é grande demais para planejar de uma vez.";
        return false;
      }
      if (r.station !== "hand" && !this.state.isStationBuilt(r.station)) {
        const stationItem = this.data.getStationBuildItem(r.station);
        if (!stationItem || !ensureQty(stationItem, 1, visiting, depth + 1)) {
          failReason = failReason || `Falta construir a estação necessária para "${r.name}".`;
          return false;
        }
      }
      for (const toolId of r.tools) {
        if (!this.state.hasUsableTool(toolId) && getVQty(toolId) < 1) {
          if (!ensureQty(toolId, 1, visiting, depth + 1)) {
            const toolItem = this.data.getItem(toolId);
            failReason = failReason || `Falta a ferramenta "${toolItem ? toolItem.name : toolId}".`;
            return false;
          }
        }
      }
      for (const inp of r.inputs) {
        if (!ensureQty(inp.item, getVQty(inp.item) + inp.qty * timesToRun, visiting, depth + 1)) return false;
      }
      for (const f of r.fuel) {
        if (!ensureQty(f.item, getVQty(f.item) + f.qty * timesToRun, visiting, depth + 1)) return false;
      }
      for (const inp of r.inputs) virtualQty.set(inp.item, getVQty(inp.item) - inp.qty * timesToRun);
      for (const f of r.fuel) virtualQty.set(f.item, getVQty(f.item) - f.qty * timesToRun);
      for (const out of r.outputs) virtualQty.set(out.item, getVQty(out.item) + out.qty * timesToRun);
      steps.push({ recipeId: r.id, count: timesToRun });
      stepBudget -= timesToRun;
      return true;
    };

    const ensureQty = (itemId, qty, visiting, depth) => {
      if (getVQty(itemId) >= qty) return true;
      if (visiting.has(itemId)) return false;
      if (depth > maxDepth) {
        const item = this.data.getItem(itemId);
        failReason = failReason || `Falta "${item ? item.name : itemId}" e essa versão do módulo só resolve até ${maxDepth} nível(is) de dependência.`;
        return false;
      }
      const r = this._pickBestRecipeForItem(itemId);
      if (!r) {
        const item = this.data.getItem(itemId);
        failReason = failReason || `Não existe nenhuma receita conhecida para produzir "${item ? item.name : itemId}".`;
        return false;
      }
      const nextVisiting = new Set(visiting);
      nextVisiting.add(itemId);
      const missing = qty - getVQty(itemId);
      const outQty = r.outputs.find((o) => o.item === itemId)?.qty || 1;
      const runs = Math.ceil(missing / outQty);
      return ensureRecipeRuns(r, runs, nextVisiting, depth);
    };

    const ok = ensureRecipeRuns(recipe, times, new Set(), 0);
    return { ok, steps, reasons: ok ? [] : [failReason || "Não foi possível montar um plano de produção."] };
  }

  /**
   * Consome 1 unidade de um Módulo de Automação (item consumível com
   * `consumable.effect === "batch_craft"`) para produzir `batchSize` (ex:
   * 10x) de uma receita, resolvendo automaticamente qualquer dependência em
   * falta: se faltar B pra fazer A mas existir C e D que juntos fazem B, o
   * módulo programa "fazer B com C e D" antes de "fazer A com B". O plano
   * inteiro roda em segundo plano conforme os recursos ficam prontos (cada
   * passo ainda respeita o tempo real de produção). É o único item do jogo
   * cujos jobs ignoram o limite de 6 na fila.
   *
   * `consumable.maxDepth`, se presente, limita a profundidade de resolução de
   * dependências (versões baratas/iniciais do módulo só resolvem 1-2 níveis).
   */
  useAutomationModule(itemId, recipeId) {
    const item = this.data.getItem(itemId);
    if (!item || !item.consumable || item.consumable.effect !== "batch_craft") {
      return { ok: false, reasons: ["Este item não é um módulo de automação."] };
    }
    if (!this.state.hasConsumableCharge(itemId)) {
      return { ok: false, reasons: ["Sem cargas restantes desse módulo."] };
    }
    const recipe = this.data.getRecipe(recipeId);
    if (!recipe) return { ok: false, reasons: ["Receita desconhecida"] };

    const batchSize = item.consumable.batchSize || 1;
    const maxDepth = item.consumable.maxDepth ?? Infinity;
    const plan = this.planProduction(recipeId, batchSize, maxDepth);
    if (!plan.ok) return { ok: false, reasons: plan.reasons };

    this.state.useConsumableCharge(itemId);

    for (const step of plan.steps) {
      const existing = this.pendingAutomationSteps.find(
        (s) => s.recipeId === step.recipeId && s.exempt && s.timeMultiplier === 1
      );
      if (existing) existing.remainingCount += step.count;
      else this.pendingAutomationSteps.push({ recipeId: step.recipeId, remainingCount: step.count, exempt: true, timeMultiplier: 1 });
    }

    const totalPlanned = plan.steps.reduce((sum, s) => sum + s.count, 0);
    const distinctRecipes = new Set(plan.steps.map((s) => s.recipeId)).size;
    this.state.addLog(
      `Usado: ${item.name} — plano montado com ${distinctRecipes} receita(s) e ${totalPlanned} tarefa(s) no total para produzir ${batchSize}x ${recipe.name}.`
    );

    this._advanceAutomationPlan();
    this._emit();
    return { ok: true, distinctRecipes, totalPlanned };
  }

  /**
   * Tenta iniciar quantos passos do plano de automação já tiverem os
   * recursos prontos. Chamado sempre que algo pode ter mudado: logo depois
   * de montar um plano, e sempre que um job termina — assim, assim que um
   * insumo intermediário fica pronto (ou uma vaga de fila libera), o
   * próximo passo é iniciado sozinho, sem o jogador precisar clicar em nada.
   * Cada passo carrega sua própria flag `exempt` (só o Módulo de Automação
   * ignora o limite de fila) e seu próprio `timeMultiplier` (o Coletor
   * Automático agenda coletas bem mais lentas que o normal).
   */
  _advanceAutomationPlan() {
    if (!this.pendingAutomationSteps.length) return;
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const step of this.pendingAutomationSteps) {
        if (step.remainingCount <= 0) continue;
        const { ok } = this.checkRequirements(step.recipeId, { ignoreQueueCap: step.exempt });
        if (!ok) continue;
        const res = this.startCraft(step.recipeId, { exemptFromQueueCap: step.exempt, timeMultiplier: step.timeMultiplier });
        if (res.ok) {
          step.remainingCount -= 1;
          progressed = true;
        }
      }
      this.pendingAutomationSteps = this.pendingAutomationSteps.filter((s) => s.remainingCount > 0);
    }
  }

  /**
   * Consome 1 carga de um Coletor Automático (item consumível com
   * `consumable.effect === "auto_gather"`) para agendar `batchSize` coletas
   * automáticas de uma receita de coleta (categoria "coleta"), sem precisar
   * clicar em "Coletar" toda vez. Em troca de não exigir atenção do
   * jogador, cada coleta agendada demora `timeMultiplier` vezes mais que o
   * normal. Diferente do Módulo de Automação, os jobs daqui respeitam
   * normalmente o limite de 6 tarefas por fila.
   */
  useAutoGatherer(itemId, recipeId) {
    const item = this.data.getItem(itemId);
    if (!item || !item.consumable || item.consumable.effect !== "auto_gather") {
      return { ok: false, reasons: ["Este item não é um coletor automático."] };
    }
    if (!this.state.hasConsumableCharge(itemId)) {
      return { ok: false, reasons: ["Sem cargas restantes desse coletor."] };
    }
    const recipe = this.data.getRecipe(recipeId);
    if (!recipe) return { ok: false, reasons: ["Receita desconhecida"] };
    if (recipe.category !== "coleta") {
      return { ok: false, reasons: ["Este coletor só funciona com receitas de coleta."] };
    }

    const batchSize = item.consumable.batchSize || 1;
    const timeMultiplier = item.consumable.timeMultiplier || 1;

    this.state.useConsumableCharge(itemId);

    const existing = this.pendingAutomationSteps.find(
      (s) => s.recipeId === recipeId && !s.exempt && s.timeMultiplier === timeMultiplier
    );
    if (existing) existing.remainingCount += batchSize;
    else this.pendingAutomationSteps.push({ recipeId, remainingCount: batchSize, exempt: false, timeMultiplier });

    this.state.addLog(
      `Usado: ${item.name} — ${batchSize}x coleta de "${recipe.name}" agendada automaticamente (cada uma ${timeMultiplier}x mais lenta que fazer à mão).`
    );

    this._advanceAutomationPlan();
    this._emit();
    return { ok: true, batchSize, timeMultiplier };
  }

  /** Promove a tarefa mais antiga da fila de uma estação para "active", se houver slot livre. */
  _promoteNextInQueue(stationId) {
    if (!this.stationHasFreeSlot(stationId)) return;
    const next = this.jobs.find((j) => j.station === stationId && j.status === "pending");
    if (!next) return;
    next.status = "active";
    const recipe = this.data.getRecipe(next.recipeId);
    this.state.addLog(`Iniciado: ${recipe.name}`);
  }

  cancelJob(jobId) {
    const idx = this.jobs.findIndex((j) => j.id === jobId && !j.done);
    if (idx === -1) return false;
    const job = this.jobs[idx];
    const recipe = this.data.getRecipe(job.recipeId);
    // devolve os insumos e o combustível já reservados (sem penalidade de cancelamento)
    for (const input of recipe.inputs) this.state.addItem(input.item, input.qty);
    for (const fuel of recipe.fuel) this.state.addItem(fuel.item, fuel.qty);
    this.jobs.splice(idx, 1);
    this.state.addLog(`Cancelado: ${recipe.name}`);
    this._promoteNextInQueue(job.station);
    this._emit();
    return true;
  }

  /**
   * Núcleo compartilhado por `tick()` (tempo real, dt pequeno) e
   * `fastForwardOffline()` (catch-up, dt potencialmente enorme): avança o
   * relógio em `totalMs`, mas nunca num passo só — sempre até o próximo
   * evento (a tarefa ativa que termina primeiro, considerando todas as
   * estações), completa o que der, promove a próxima da fila local
   * (`_promoteNextInQueue`) e tenta materializar mais passos do plano de
   * automação (`_advanceAutomationPlan`, que também enfileira o que faltar
   * de um Coletor Automático/Módulo de Automação), e só então consome o
   * próximo pedaço do tempo restante. Isso garante que nenhum tempo "sobra
   * jogado fora": um dt gigante (aba que ficou congelada em segundo plano e
   * volta, ou tempo offline entre sessões) encadeia por quantas tarefas
   * couberem — na fila local e nas que ainda esperavam no plano de
   * automação — em vez de completar só 1 por estação e descartar o resto.
   *
   * `opts.notify`, quando true, dispara os listeners de conclusão em tempo
   * real (notificação do navegador) — só o `tick()` normal usa isso; o
   * catch-up offline nunca notifica (evita uma enxurrada de notificações
   * de coisas que "terminaram" há horas, assim que o jogo carrega).
   */
  _advanceClock(totalMs, opts = {}) {
    const completedRecipeNames = [];
    const producedItems = new Map(); // itemId -> qty total produzida
    let remaining = totalMs;
    let changed = false;
    // limite de segurança contra loop infinito; nunca deveria ser atingido em uso normal
    let safety = 100000;

    while (remaining > 0 && safety-- > 0) {
      const activeJobs = this.jobs.filter((j) => j.status === "active");
      if (!activeJobs.length) break;

      const nextNeeded = Math.min(...activeJobs.map((j) => j.totalTimeMs - j.elapsedMs));
      const step = Math.min(remaining, nextNeeded);
      const stationsToPromote = new Set();

      for (const job of activeJobs) {
        job.elapsedMs += step;
        if (job.elapsedMs >= job.totalTimeMs) {
          const recipe = this.data.getRecipe(job.recipeId);
          this._completeJob(job);
          completedRecipeNames.push(recipe.name);
          for (const output of recipe.outputs) {
            producedItems.set(output.item, (producedItems.get(output.item) || 0) + output.qty);
          }
          if (opts.notify) this._emitJobComplete(job, recipe);
          stationsToPromote.add(job.station);
          changed = true;
        }
      }
      remaining -= step;

      if (stationsToPromote.size) {
        this.jobs = this.jobs.filter((j) => !j.done);
        for (const stationId of stationsToPromote) this._promoteNextInQueue(stationId);
        this._advanceAutomationPlan();
      }
    }

    return { changed, completedRecipeNames, producedItems };
  }

  /** Chamado periodicamente (ex: a cada 100-250ms) com o delta em milissegundos reais. */
  tick(dtMs) {
    const { changed } = this._advanceClock(dtMs, { notify: true });
    if (changed) this._emit();
  }

  /**
   * Credita produção que teria acontecido enquanto o jogador estava fora
   * (chamado uma vez, logo depois de carregar um save). `offlineRealMs` é o
   * tempo real decorrido desde o último save, e é consumido por inteiro
   * encadeando pela fila local e pelo plano de automação pendente (ver
   * `_advanceClock`) — não fica limitado às tarefas que já existiam como
   * job de verdade no momento do save.
   */
  fastForwardOffline(offlineRealMs) {
    if (offlineRealMs <= 0) return { completedCount: 0, completedRecipeNames: [], producedItems: new Map() };
    const { completedRecipeNames, producedItems } = this._advanceClock(offlineRealMs, { notify: false });
    this._emit();
    return { completedCount: completedRecipeNames.length, completedRecipeNames, producedItems };
  }

  _completeJob(job) {
    const recipe = this.data.getRecipe(job.recipeId);
    job.done = true;

    for (const output of recipe.outputs) this.state.addItem(output.item, output.qty);

    for (const toolId of recipe.tools) {
      const broke = this.state.wearTool(toolId, recipe.toolDurabilityCost ?? 1);
      if (broke) {
        const item = this.data.getItem(toolId);
        this.state.addLog(`Ferramenta quebrou: ${item ? item.name : toolId}`);
      }
    }

    // se a receita produz uma estação, registra como construída
    for (const output of recipe.outputs) {
      const stationBuilt = this.data.stations.find((s) => this.data.getStationBuildItem(s.id) === output.item);
      if (stationBuilt) this.state.markStationBuilt(stationBuilt.id);
    }

    this.state.discoveredRecipes.add(recipe.id);
    this.state.addLog(`Concluído: ${recipe.name} (+${recipe.outputs.map((o) => `${o.qty}x ${o.item}`).join(", ")})`);
  }

  getQueue() {
    const waitingCount = new Map(); // station -> quantos "pending" já passamos, pra dar a posição na fila
    return this.jobs.map((j) => {
      const recipe = this.data.getRecipe(j.recipeId);
      let queuePosition = null;
      if (j.status === "pending") {
        const n = (waitingCount.get(j.station) || 0) + 1;
        waitingCount.set(j.station, n);
        queuePosition = n;
      }
      return {
        ...j,
        recipeName: recipe.name,
        progress: j.status === "pending" ? 0 : Math.min(1, j.elapsedMs / j.totalTimeMs),
        remainingMs: j.status === "pending" ? j.totalTimeMs : Math.max(0, j.totalTimeMs - j.elapsedMs),
        queuePosition,
      };
    });
  }
}
