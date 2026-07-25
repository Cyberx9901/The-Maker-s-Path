import { tierClass, formatTime } from "./helpers.js";
import { renderRecipeCard } from "./RecipeCard.js";

export function renderStationsView(container, ctx) {
  container.innerHTML = "";
  const info = document.createElement("p");
  info.className = "desc";
  info.textContent = "Estações são necessárias para a maioria das receitas de processamento. Construa-as usando a receita correspondente.";
  container.append(info);

  const boostMs = ctx.state.getActiveBoostRemainingMs("queue_boost");
  if (boostMs > 0) {
    const boostLine = document.createElement("p");
    boostLine.className = "req-line ok";
    boostLine.textContent = `Catalisador de Produção ativo: fila +${ctx.state.getActiveBoostAmount("queue_boost")} em todas as estações por mais ${formatTime(boostMs)}.`;
    container.append(boostLine);
  }

  const grid = document.createElement("div");
  grid.className = "grid";

  const sorted = [...ctx.data.stations].sort((a, b) => a.tier - b.tier);
  for (const st of sorted) {
    const built = ctx.state.isStationBuilt(st.id);
    const card = document.createElement("div");
    card.className = "card";

    const title = document.createElement("div");
    title.className = "card-title";
    title.innerHTML = `<strong>${st.name}</strong>`;
    const tier = document.createElement("span");
    tier.className = `tier-chip ${tierClass(st.tier)}`;
    tier.textContent = built ? "Construída" : `Tier ${st.tier}`;
    title.append(tier);
    card.append(title);

    const desc = document.createElement("div");
    desc.className = "desc";
    desc.textContent = st.description;
    card.append(desc);

    const meta = document.createElement("div");
    meta.className = "req-line";
    const regular = ctx.engine.regularJobsForStation(st.id);
    const total = ctx.engine.totalJobsForStation(st.id);
    const automation = total - regular;
    const busy = ctx.engine.activeJobsForStation(st.id) > 0;
    meta.textContent = `Processa 1 tarefa por vez · ${busy ? "Em uso" : "Livre"} · Fila: ${regular}/${ctx.engine.effectiveMaxQueuePerStation()}${automation > 0 ? ` (+${automation} automação)` : ""}`;
    card.append(meta);

    grid.append(card);
  }
  container.append(grid);

  const heading = document.createElement("div");
  heading.className = "section-heading";
  heading.textContent = "Construir Estações";
  container.append(heading);

  const buildGrid = document.createElement("div");
  buildGrid.className = "grid";
  const buildRecipes = ctx.data.recipes.filter((r) => r.category === "estacoes");
  for (const r of buildRecipes) buildGrid.append(renderRecipeCard(r, ctx));
  container.append(buildGrid);
}
