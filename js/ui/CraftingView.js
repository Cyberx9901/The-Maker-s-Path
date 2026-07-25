import { renderRecipeCard } from "./RecipeCard.js";
import { categoryLabel } from "./helpers.js";

let filterState = { category: "all", station: "all", text: "", onlyDiscovered: true, onlyCraftable: false };

export function renderCraftingView(container, ctx) {
  container.innerHTML = "";

  const bar = document.createElement("div");
  bar.className = "filter-bar";

  const categories = [...new Set(ctx.data.recipes.map((r) => r.category))].sort();
  const catSelect = document.createElement("select");
  catSelect.innerHTML = `<option value="all">Todas as categorias</option>` + categories.map((c) => `<option value="${c}">${categoryLabel(c)}</option>`).join("");
  catSelect.value = filterState.category;
  catSelect.addEventListener("change", () => { filterState.category = catSelect.value; renderCraftingView(container, ctx); });

  const stations = [...ctx.data.stations].sort((a, b) => a.tier - b.tier);
  const stSelect = document.createElement("select");
  stSelect.innerHTML = `<option value="all">Todas as estações</option>` + stations.map((s) => `<option value="${s.id}">${s.name}</option>`).join("");
  stSelect.value = filterState.station;
  stSelect.addEventListener("change", () => { filterState.station = stSelect.value; renderCraftingView(container, ctx); });

  const textInput = document.createElement("input");
  textInput.type = "text";
  textInput.placeholder = "Buscar receita ou item...";
  textInput.value = filterState.text;
  textInput.addEventListener("input", () => { filterState.text = textInput.value; renderCraftingView(container, ctx); });

  const discLabel = document.createElement("label");
  discLabel.style.fontSize = "0.85rem";
  discLabel.style.color = "var(--text-dim)";
  const discCheck = document.createElement("input");
  discCheck.type = "checkbox";
  discCheck.checked = filterState.onlyDiscovered;
  discCheck.addEventListener("change", () => { filterState.onlyDiscovered = discCheck.checked; renderCraftingView(container, ctx); });
  discLabel.append(discCheck, " Apenas descobertas");

  const craftLabel = document.createElement("label");
  craftLabel.style.fontSize = "0.85rem";
  craftLabel.style.color = "var(--text-dim)";
  const craftCheck = document.createElement("input");
  craftCheck.type = "checkbox";
  craftCheck.checked = filterState.onlyCraftable;
  craftCheck.addEventListener("change", () => { filterState.onlyCraftable = craftCheck.checked; renderCraftingView(container, ctx); });
  craftLabel.append(craftCheck, " Apenas prontas para produzir");

  bar.append(catSelect, stSelect, textInput, discLabel, craftLabel);
  container.append(bar);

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

  const counter = document.createElement("p");
  counter.className = "desc";
  counter.textContent = `${recipes.length} receita(s) — ${ctx.data.recipes.length} no total no jogo.`;
  container.append(counter);

  if (!recipes.length) {
    container.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Nenhuma receita encontrada com esses filtros." }));
    return;
  }

  const grid = document.createElement("div");
  grid.className = "grid";
  for (const r of recipes) grid.append(renderRecipeCard(r, ctx));
  container.append(grid);
}
