// Motor de crafting: valida requisitos, mantém a fila de produção por
// estação (com slots paralelos), consome insumos/combustível ao iniciar e
// entrega os resultados + desgasta ferramentas ao concluir.
let jobCounter = 0;

export class CraftingEngine {
  constructor(dataStore, gameState) {
    this.data = dataStore;
    this.state = gameState;
    /** @type {Array<Job>} */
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

  /** Quantos slots da estação estão ocupados por jobs não concluídos. */
  activeJobsForStation(stationId) {
    return this.jobs.filter((j) => j.station === stationId && !j.done).length;
  }

  /** Retorna { ok, reasons[] } explicando o que falta para iniciar a receita. */
  checkRequirements(recipeId) {
    const recipe = this.data.getRecipe(recipeId);
    const reasons = [];
    if (!recipe) return { ok: false, reasons: ["Receita desconhecida"] };

    if (!this.state.isStationBuilt(recipe.station)) {
      const st = this.data.getStation(recipe.station);
      reasons.push(`Requer estação: ${st ? st.name : recipe.station}`);
    } else {
      const st = this.data.getStation(recipe.station);
      const slots = st ? st.parallelSlots : 1;
      if (this.activeJobsForStation(recipe.station) >= slots) {
        reasons.push(`Estação ocupada (${slots} slot(s) em uso)`);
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

    jobCounter += 1;
    const job = {
      id: `job_${jobCounter}`,
      recipeId,
      station: recipe.station,
      totalTimeMs: recipe.time * 1000,
      elapsedMs: 0,
      done: false,
    };
    this.jobs.push(job);
    this.state.addLog(`Iniciado: ${recipe.name}`);
    this._emit();
    return { ok: true, job };
  }

  cancelJob(jobId) {
    const idx = this.jobs.findIndex((j) => j.id === jobId && !j.done);
    if (idx === -1) return false;
    const job = this.jobs[idx];
    const recipe = this.data.getRecipe(job.recipeId);
    // devolve os insumos e o combustível já consumidos (sem penalidade de cancelamento)
    for (const input of recipe.inputs) this.state.addItem(input.item, input.qty);
    for (const fuel of recipe.fuel) this.state.addItem(fuel.item, fuel.qty);
    this.jobs.splice(idx, 1);
    this.state.addLog(`Cancelado: ${recipe.name}`);
    this._emit();
    return true;
  }

  /** Chamado periodicamente (ex: a cada 100-250ms) com o delta em milissegundos reais. */
  tick(dtMs) {
    let changed = false;
    for (const job of this.jobs) {
      if (job.done) continue;
      job.elapsedMs += dtMs * this.timeScale;
      if (job.elapsedMs >= job.totalTimeMs) {
        this._completeJob(job);
        changed = true;
      }
    }
    if (changed) {
      this.jobs = this.jobs.filter((j) => !j.done);
      this._emit();
    }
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
    return this.jobs.map((j) => {
      const recipe = this.data.getRecipe(j.recipeId);
      return {
        ...j,
        recipeName: recipe.name,
        progress: Math.min(1, j.elapsedMs / j.totalTimeMs),
        remainingMs: Math.max(0, j.totalTimeMs - j.elapsedMs),
      };
    });
  }
}
