// Constrói a árvore recursiva "como criar este item" e a lista "usado em",
// usada pela tela de Pesquisa. Puramente funções de leitura sobre o DataStore.
const MAX_DEPTH = 8;

export class ProductionTree {
  constructor(dataStore) {
    this.data = dataStore;
  }

  /**
   * Retorna um nó de árvore para itemId:
   * { itemId, recipes: [ { recipe, inputs: [nó, ...] }, ... ] }
   * `pathVisited` evita ciclos (ex: A precisa de B que precisa de A).
   */
  buildCraftTree(itemId, depth = 0, pathVisited = new Set()) {
    const item = this.data.getItem(itemId);
    if (!item) return { itemId, missing: true, recipes: [] };

    if (pathVisited.has(itemId) || depth >= MAX_DEPTH) {
      return { itemId, cyclic: pathVisited.has(itemId), depthLimited: depth >= MAX_DEPTH, recipes: [] };
    }

    const nextVisited = new Set(pathVisited);
    nextVisited.add(itemId);

    const producingRecipes = this.data.getRecipesProducing(itemId);
    const recipeNodes = producingRecipes.map((recipe) => ({
      recipe,
      inputs: recipe.inputs.map((inp) => this.buildCraftTree(inp.item, depth + 1, nextVisited)),
      fuel: recipe.fuel.map((f) => ({ itemId: f.item, qty: f.qty })),
      tools: recipe.tools,
    }));

    return { itemId, recipes: recipeNodes };
  }

  /** Lista simples (não recursiva) de receitas que consomem este item como insumo, combustível ou ferramenta. */
  getUsedIn(itemId) {
    return this.data.getRecipesUsing(itemId);
  }
}
