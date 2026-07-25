// Carrega os arquivos de dados (items.json, recipes.json, stations.json) e
// constrói índices para busca rápida. Nenhuma receita ou item é escrito aqui
// "no braço" — tudo vem dos JSON em /data, então adicionar conteúdo nunca
// exige tocar neste arquivo.
export class DataStore {
  constructor() {
    this.items = [];
    this.recipes = [];
    this.stations = [];

    this.itemsById = new Map();
    this.recipesById = new Map();
    this.stationsById = new Map();

    // item -> [recipeId, ...] onde o item aparece como resultado (output)
    this.recipesByOutput = new Map();
    // item -> [recipeId, ...] onde o item é usado como insumo, combustível ou ferramenta
    this.recipesByUsage = new Map();
  }

  async load(baseUrl = "data") {
    const [items, recipes, stations] = await Promise.all([
      fetch(`${baseUrl}/items.json`).then((r) => r.json()),
      fetch(`${baseUrl}/recipes.json`).then((r) => r.json()),
      fetch(`${baseUrl}/stations.json`).then((r) => r.json()),
    ]);
    this.items = items;
    this.recipes = recipes;
    this.stations = stations;
    this._buildIndices();
    return this;
  }

  _buildIndices() {
    for (const item of this.items) this.itemsById.set(item.id, item);
    for (const st of this.stations) this.stationsById.set(st.id, st);
    for (const r of this.recipes) {
      this.recipesById.set(r.id, r);

      for (const out of r.outputs) {
        this._pushIndex(this.recipesByOutput, out.item, r.id);
      }

      const usageIds = new Set([
        ...r.inputs.map((i) => i.item),
        ...r.fuel.map((f) => f.item),
        ...r.tools,
      ]);
      for (const itemId of usageIds) {
        this._pushIndex(this.recipesByUsage, itemId, r.id);
      }
    }
  }

  _pushIndex(map, key, value) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(value);
  }

  getItem(id) {
    return this.itemsById.get(id) || null;
  }

  getRecipe(id) {
    return this.recipesById.get(id) || null;
  }

  getStation(id) {
    return this.stationsById.get(id) || null;
  }

  getRecipesProducing(itemId) {
    return (this.recipesByOutput.get(itemId) || []).map((id) => this.recipesById.get(id));
  }

  getRecipesUsing(itemId) {
    return (this.recipesByUsage.get(itemId) || []).map((id) => this.recipesById.get(id));
  }

  /** Estação necessária para "abrir" (construir) outra estação, se houver. */
  getStationBuildItem(stationId) {
    const st = this.getStation(stationId);
    if (!st || !st.buildRecipe) return null;
    const recipe = this.getRecipe(st.buildRecipe);
    return recipe ? recipe.outputs[0]?.item ?? null : null;
  }
}
