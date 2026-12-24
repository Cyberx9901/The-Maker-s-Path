import { renderRecipeCard } from "./RecipeCard.js";
import { categoryLabel } from "./helpers.js";

let filterState = { category: "all", station: "all", text: "", onlyDiscovered: true, onlyCraftable: false, onlyFavorite: false };

export function renderCraftingView(container, ctx) {
  container.innerHTML = "";

  const bar = document.createElement("div");
  bar.className = "filter-bar";

  const categories = [...new Set(ctx.data.recipes.map((r) => r.category))].sort();
  const catSelect = document.createElement("select");
  catSelect.innerHTML = `<option value="all">Todas as categorias</option>` + categories.map((c) => `<option value="${c}">${categoryLabel(c)}</option>`).join("");
  catSelect.value = filterState.category;
  catSelect.addEventListener("change", () => { filterState.category = catSelect.value; drawResults(); });

  const stations = [...ctx.data.stations].sort((a, b) => a.tier - b.tier);
  const stSelect = document.createElement("select");
  stSelect.innerHTML = `<option value="all">Todas as estações</option>` + stations.map((s) => `<option value="${s.id}">${s.name}</option>`).join("");
  stSelect.value = filterState.station;
  stSelect.addEventListener("change", () => { filterState.station = stSelect.value; drawResults(); });

  const textInput = document.createElement("input");
  textInput.type = "text";
  textInput.placeholder = "Buscar receita ou item...";
  textInput.value = filterState.text;
  textInput.addEventListener("input", () => { filterState.text = textInput.value; drawResults(); });

  const discLabel = document.createElement("label");
  discLabel.style.fontSize = "0.85rem";
  discLabel.style.color = "var(--text-dim)";
  const discCheck = document.createElement("input");
  discCheck.type = "checkbox";
  discCheck.checked = filterState.onlyDiscovered;
  discCheck.addEventListener("change", () => { filterState.onlyDiscovered = discCheck.checked; drawResults(); });
  discLabel.append(discCheck, " Apenas descobertas");

  const craftLabel = document.createElement("label");
  craftLabel.style.fontSize = "0.85rem";
  craftLabel.style.color = "var(--text-dim)";
  const craftCheck = document.createElement("input");
  craftCheck.type = "checkbox";
  craftCheck.checked = filterState.onlyCraftable;
  craftCheck.addEventListener("change", () => { filterState.onlyCraftable = craftCheck.checked; drawResults(); });
  craftLabel.append(craftCheck, " Apenas prontas para produzir");

  const favLabel = document.createElement("label");
  favLabel.style.fontSize = "0.85rem";
  favLabel.style.color = "var(--text-dim)";
  const favCheck = document.createElement("input");
  favCheck.type = "checkbox";
  favCheck.checked = filterState.onlyFavorite;
  favCheck.addEventListener("change", () => { filterState.onlyFavorite = favCheck.checked; drawResults(); });
  favLabel.append(favCheck, " ★ Apenas favoritas");

  bar.append(catSelect, stSelect, textInput, discLabel, craftLabel, favLabel);
  container.append(bar);

  const resultsContainer = document.createElement("div");
  container.append(resultsContainer);

  // Redesenha só a lista de resultados, sem recriar a barra de filtro — assim
  // o campo de texto nunca perde o foco enquanto o jogador digita.
  function drawResults() {
    resultsContainer.innerHTML = "";

    let recipes = ctx.data.recipes.filter((r) => r.category !== "coleta");
    if (filterState.category !== "all") recipes = recipes.filter((r) => r.category === filterState.category);
    if (filterState.station !== "all") recipes = recipes.filter((r) => r.station === filterState.station);
    if (filterState.onlyDiscovered) recipes = recipes.filter((r) => ctx.state.discoveredRecipes.has(r.id));
    if (filterState.text.trim()) {
      const q = filterState.text.trim().toLowerCase();
      recipes = recipes.filter((r) => {
        if (r.name.toLowerCase().includes(q)) return true;
        return r.outputs.some((o) => (ctx.data.getItem(o.item)?.name || "").toLowerCase().includes(q));
      });
    }
    if (filterState.onlyCraftable) recipes = recipes.filter((r) => ctx.engine.checkRequirements(r.id).ok);
    if (filterState.onlyFavorite) recipes = recipes.filter((r) => ctx.state.isFavoriteRecipe(r.id));

    const counter = document.createElement("p");
    counter.className = "desc";
    counter.textContent = `${recipes.length} receita(s) — ${ctx.data.recipes.length} no total no jogo.`;
    resultsContainer.append(counter);

    if (!recipes.length) {
      resultsContainer.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Nenhuma receita encontrada com esses filtros." }));
      return;
    }

    const grid = document.createElement("div");
    grid.className = "grid";
    for (const r of recipes) grid.append(renderRecipeCard(r, ctx));
    resultsContainer.append(grid);
  }

  drawResults();
}
