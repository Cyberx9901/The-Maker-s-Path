// Estado mutável do jogador: inventário, estações construídas, durabilidade
// das ferramentas e receitas já descobertas.
const START_UNLOCKED_CATEGORIES = new Set(["coleta"]);

export class GameState {
  constructor(dataStore) {
    this.data = dataStore;

    /** itemId -> quantidade (int) */
    this.inventory = new Map();

    /** stationId -> quantidade construída (normalmente 0 ou 1+) */
    this.stationsBuilt = new Map([["hand", 1]]);

    /** itemId (ferramenta) -> array de { durability, maxDurability } por unidade possuída */
    this.toolInstances = new Map();

    /** itemId (consumível com cargas, ex: catalisador) -> array de { charges, maxCharges } por unidade possuída */
    this.consumableInstances = new Map();

    /** Array de { effect, boostAmount, expiresAt } — bônus temporários ativos (ex: +fila) */
    this.activeBoosts = [];

    /** Set de recipeId já descobertas/visíveis para o jogador */
    this.discoveredRecipes = new Set();

    /** Set de recipeId marcadas como favoritas pelo jogador (atalho pra achar as que mais usa) */
    this.favoriteRecipes = new Set();

    /** log de eventos recentes, mais novo primeiro */
    this.log = [];

    this._discoverInitial();
  }

  _discoverInitial() {
    // Toda receita de coleta (sem insumos, estação "hand") começa descoberta,
    // assim como toda receita de construção de estação nível 1 e o primeiro
    // martelo de pedra, para o jogador ter por onde começar.
    for (const r of this.data.recipes) {
      if (r.category === "coleta" || r.inputs.length === 0) {
        this.discoveredRecipes.add(r.id);
      }
    }
    const stoneHammerRecipe = this.data.recipes.find((r) => r.outputs.some((o) => o.item === "stone_hammer"));
    if (stoneHammerRecipe) this.discoveredRecipes.add(stoneHammerRecipe.id);
    for (const r of this.data.recipes) {
      if (r.category === "estacoes" && r.tier === 1) this.discoveredRecipes.add(r.id);
    }
  }

  /** Sem limite: guarda do início ao fim da partida (zera junto com o resto do estado ao começar um jogo novo). */
  addLog(message) {
    this.log.unshift({ message, time: Date.now() });
  }

  /** Apaga todo o histórico do registro (não afeta inventário, receitas descobertas, favoritas nem a fila). */
  clearLog() {
    this.log = [];
  }

  getQty(itemId) {
    return this.inventory.get(itemId) || 0;
  }

  hasQty(itemId, qty) {
    return this.getQty(itemId) >= qty;
  }

  addItem(itemId, qty) {
    if (qty <= 0) return;
    this.inventory.set(itemId, this.getQty(itemId) + qty);
    const item = this.data.getItem(itemId);
    if (item && item.tool) {
      const list = this.toolInstances.get(itemId) || [];
      for (let i = 0; i < qty; i++) list.push({ durability: item.tool.maxDurability, maxDurability: item.tool.maxDurability });
      this.toolInstances.set(itemId, list);
    }
    if (item && item.consumable) {
      const list = this.consumableInstances.get(itemId) || [];
      for (let i = 0; i < qty; i++) list.push({ charges: item.consumable.charges, maxCharges: item.consumable.charges });
      this.consumableInstances.set(itemId, list);
    }
    this._discoverRecipesUsingOrProducing(itemId);
  }

  removeItem(itemId, qty) {
    const current = this.getQty(itemId);
    if (current < qty) throw new Error(`Estoque insuficiente de ${itemId}`);
    this.inventory.set(itemId, current - qty);
  }

  _discoverRecipesUsingOrProducing(itemId) {
    for (const r of this.data.getRecipesUsing(itemId)) this.discoveredRecipes.add(r.id);
    for (const r of this.data.getRecipesProducing(itemId)) this.discoveredRecipes.add(r.id);
  }

  isFavoriteRecipe(recipeId) {
    return this.favoriteRecipes.has(recipeId);
  }

  toggleFavoriteRecipe(recipeId) {
    if (this.favoriteRecipes.has(recipeId)) this.favoriteRecipes.delete(recipeId);
    else this.favoriteRecipes.add(recipeId);
  }

  isStationBuilt(stationId) {
    if (stationId === "hand") return true;
    return (this.stationsBuilt.get(stationId) || 0) > 0;
  }

  markStationBuilt(stationId) {
    this.stationsBuilt.set(stationId, (this.stationsBuilt.get(stationId) || 0) + 1);
  }

  /** Retorna a melhor instância disponível (maior durabilidade) de uma ferramenta, ou null. */
  getUsableToolInstance(toolItemId) {
    const list = this.toolInstances.get(toolItemId) || [];
    let best = null;
    for (const inst of list) {
      if (inst.durability > 0 && (!best || inst.durability > best.durability)) best = inst;
    }
    return best;
  }

  hasUsableTool(toolItemId) {
    return this.getUsableToolInstance(toolItemId) !== null;
  }

  /** Desgasta uma ferramenta; remove a instância e 1 unidade do inventário se quebrar. Retorna true se quebrou. */
  wearTool(toolItemId, amount) {
    const inst = this.getUsableToolInstance(toolItemId);
    if (!inst) return false;
    inst.durability -= amount;
    if (inst.durability <= 0) {
      const list = this.toolInstances.get(toolItemId) || [];
      const idx = list.indexOf(inst);
      if (idx >= 0) list.splice(idx, 1);
      this.inventory.set(toolItemId, Math.max(0, this.getQty(toolItemId) - 1));
      return true;
    }
    return false;
  }

  /** Quantas cargas restam, somando todas as unidades possuídas de um consumível. */
  getConsumableCharges(itemId) {
    const list = this.consumableInstances.get(itemId) || [];
    return list.reduce((sum, inst) => sum + inst.charges, 0);
  }

  hasConsumableCharge(itemId) {
    return this.getConsumableCharges(itemId) > 0;
  }

  /** Gasta 1 carga do consumível; some do inventário quando a última unidade fica sem cargas (estragou). Retorna true se conseguiu gastar. */
  useConsumableCharge(itemId) {
    const list = this.consumableInstances.get(itemId) || [];
    const inst = list.find((i) => i.charges > 0);
    if (!inst) return false;
    inst.charges -= 1;
    if (inst.charges <= 0) {
      const idx = list.indexOf(inst);
      if (idx >= 0) list.splice(idx, 1);
      this.inventory.set(itemId, Math.max(0, this.getQty(itemId) - 1));
    }
    return true;
  }

  /** Adiciona um bônus temporário (ex: +capacidade de fila) que expira sozinho depois de `durationMs`. */
  addActiveBoost(effect, boostAmount, durationMs) {
    this.activeBoosts.push({ effect, boostAmount, expiresAt: Date.now() + durationMs });
  }

  /** Soma os bônus ainda válidos (não expirados) de um efeito. Limpa os expirados na mesma chamada. */
  getActiveBoostAmount(effect) {
    const now = Date.now();
    this.activeBoosts = this.activeBoosts.filter((b) => b.expiresAt > now);
    return this.activeBoosts.filter((b) => b.effect === effect).reduce((sum, b) => sum + b.boostAmount, 0);
  }

  /** Milissegundos restantes do bônus ativo mais longo daquele efeito (0 se nenhum ativo). */
  getActiveBoostRemainingMs(effect) {
    const now = Date.now();
    const active = this.activeBoosts.filter((b) => b.effect === effect && b.expiresAt > now);
    if (!active.length) return 0;
    return Math.max(...active.map((b) => b.expiresAt - now));
  }
}
