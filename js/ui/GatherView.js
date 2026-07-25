import { renderRecipeCard } from "./RecipeCard.js";

export function renderGatherView(container, ctx) {
  container.innerHTML = "";
  const info = document.createElement("p");
  info.className = "desc";
  info.textContent = "Ações de coleta manual: não exigem estação nem ferramentas. É por aqui que toda cadeia produtiva começa.";
  container.append(info);

  const recipes = ctx.data.recipes.filter((r) => r.category === "coleta" || (r.station === "hand" && r.inputs.length === 0));
  const grid = document.createElement("div");
  grid.className = "grid";
  for (const r of recipes) grid.append(renderRecipeCard(r, ctx));
  container.append(grid);
}
