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
    this.timeScale = 1;
    this.listeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn();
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

  /** Total de tarefas (ativa + na fila) para uma estação, contra o limite efetivo (base + bônus de catalisador ativo). */
  totalJobsForStation(stationId) {
    return this.jobs.filter((j) => j.station === stationId).length;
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
   */
  checkRequirements(recipeId) {
    const recipe = this.data.getRecipe(recipeId);
    const reasons = [];
    if (!recipe) return { ok: false, reasons: ["Receita desconhecida"] };

    if (!this.state.isStationBuilt(recipe.station)) {
      const st = this.data.getStation(recipe.station);
      reasons.push(`Requer estação: ${st ? st.name : recipe.station}`);
    } else {
      const max = this.effectiveMaxQueuePerStation();
      if (this.totalJobsForStation(recipe.station) >= max) {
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

  startCraft(recipeId) {
    const { ok, reasons } = this.checkRequirements(recipeId);
    if (!ok) return { ok: false, reasons };
    const recipe = this.data.getRecipe(recipeId);

    for (const input of recipe.inputs) this.state.removeItem(input.item, input.qty);
    for (const fuel of recipe.fuel) this.state.removeItem(fuel.item, fuel.qty);

    const startsNow = this.stationHasFreeSlot(recipe.station);
    const job = {
      id: this.generateJobId(),
      recipeId,
      station: recipe.station,
      totalTimeMs: recipe.time * 1000,
      elapsedMs: 0,
      status: startsNow ? "active" : "pending",
      done: false,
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
   * Consome 1 unidade de um Módulo de Automação (item consumível com
   * `consumable.effect === "batch_craft"`) para enfileirar de uma vez o
   * tamanho de lote configurado (`batchSize`, ex: 10x) de uma receita à
   * escolha — em vez de clicar em "Produzir" repetidamente. Respeita o
   * limite de fila normalmente: se não couber tudo, enfileira o que der e
   * avisa quantas entraram.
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

    const { ok, reasons } = this.checkRequirements(recipeId);
    if (!ok) return { ok: false, reasons };

    const batchSize = item.consumable.batchSize || 1;
    this.state.useConsumableCharge(itemId);

    let queued = 0;
    for (let i = 0; i < batchSize; i++) {
      const res = this.startCraft(recipeId);
      if (!res.ok) break;
      queued++;
    }
    this.state.addLog(`Usado: ${item.name} — ${queued}x ${recipe.name} adicionado(s) à fila automaticamente.`);
    this._emit();
    return { ok: true, queued, requested: batchSize };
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

  /** Chamado periodicamente (ex: a cada 100-250ms) com o delta em milissegundos reais. */
  tick(dtMs) {
    let changed = false;
    const stationsToPromote = new Set();
    for (const job of this.jobs) {
      if (job.status !== "active") continue;
      job.elapsedMs += dtMs * this.timeScale;
      if (job.elapsedMs >= job.totalTimeMs) {
        this._completeJob(job);
        stationsToPromote.add(job.station);
        changed = true;
      }
    }
    if (changed) {
      this.jobs = this.jobs.filter((j) => !j.done);
      for (const stationId of stationsToPromote) this._promoteNextInQueue(stationId);
      this._emit();
    }
  }

  /**
   * Credita produção que teria acontecido enquanto o jogador estava fora
   * (chamado uma vez, logo depois de carregar um save). `offlineRealMs` é o
   * tempo real decorrido desde o último save; é multiplicado pela mesma
   * `timeScale` salva, igual ao tick() normal. Para cada estação, consome
   * esse tempo pela fila em ordem: completa quantas tarefas couberem
   * (encadeando pra próxima da fila) e deixa a tarefa em andamento com o
   * progresso parcial correto quando o tempo acaba no meio dela. Só processa
   * o que já estava de fato na fila (no máximo 6 por estação) — tempo
   * offline que sobra além disso não gera produção extra.
   */
  fastForwardOffline(offlineRealMs) {
    const gameMs = offlineRealMs * this.timeScale;
    const completedRecipeNames = [];
    const producedItems = new Map(); // itemId -> qty total produzida
    if (gameMs <= 0) return { completedCount: 0, completedRecipeNames, producedItems };

    const stationIds = new Set(this.jobs.map((j) => j.station));
    for (const stationId of stationIds) {
      let remaining = gameMs;
      const stationJobs = this.jobs.filter((j) => j.station === stationId);
      for (const job of stationJobs) {
        if (remaining <= 0) break;
        const recipe = this.data.getRecipe(job.recipeId);
        const needed = job.totalTimeMs - job.elapsedMs;
        if (remaining >= needed) {
          remaining -= needed;
          job.elapsedMs = job.totalTimeMs;
          completedRecipeNames.push(recipe.name);
          for (const output of recipe.outputs) {
            producedItems.set(output.item, (producedItems.get(output.item) || 0) + output.qty);
          }
          this._completeJob(job);
        } else {
          job.status = "active";
          job.elapsedMs += remaining;
          remaining = 0;
        }
      }
    }

    this.jobs = this.jobs.filter((j) => !j.done);
    for (const stationId of stationIds) this._promoteNextInQueue(stationId);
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
