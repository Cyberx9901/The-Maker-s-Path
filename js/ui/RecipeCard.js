import { tierClass, itemPill, stationName } from "./helpers.js";
import { formatTime } from "./helpers.js";

/** Constrói o card de uma receita, reutilizado nas abas Coleta e Receitas. */
export function renderRecipeCard(recipe, ctx) {
  const { ok, reasons } = ctx.engine.checkRequirements(recipe.id);
  const card = document.createElement("div");
  card.className = "card";

  const title = document.createElement("div");
  title.className = "card-title";
  const strong = document.createElement("strong");
  strong.textContent = recipe.name;
  const tier = document.createElement("span");
  tier.className = `tier-chip ${tierClass(recipe.tier)}`;
  tier.textContent = `Tier ${recipe.tier}`;
  title.append(strong, tier);
  card.append(title);

  if (recipe.description) {
    const desc = document.createElement("div");
    desc.className = "desc";
    desc.textContent = recipe.description;
    card.append(desc);
  }

  const meta = document.createElement("div");
  meta.className = "req-line";
  meta.textContent = `Estação: ${stationName(ctx, recipe.station)} · Tempo: ${formatTime(recipe.time * 1000)}`;
  card.append(meta);

  if (recipe.tools.length) {
    const toolsRow = document.createElement("div");
    toolsRow.className = "io-row";
    for (const toolId of recipe.tools) {
      const has = ctx.state.hasUsableTool(toolId);
      toolsRow.append(itemPill(toolId, 1, ctx, { haveEnough: has }));
    }
    card.append(labeledRow("Ferramentas:", toolsRow));
  }

  if (recipe.inputs.length) {
    const inputsRow = document.createElement("div");
    inputsRow.className = "io-row";
    for (const inp of recipe.inputs) {
      inputsRow.append(itemPill(inp.item, inp.qty, ctx, { haveEnough: ctx.state.hasQty(inp.item, inp.qty) }));
    }
    card.append(labeledRow("Insumos:", inputsRow));
  }

  if (recipe.fuel.length) {
    const fuelRow = document.createElement("div");
    fuelRow.className = "io-row";
    for (const f of recipe.fuel) {
      fuelRow.append(itemPill(f.item, f.qty, ctx, { haveEnough: ctx.state.hasQty(f.item, f.qty) }));
    }
    card.append(labeledRow("Combustível:", fuelRow));
  }

  const outputsRow = document.createElement("div");
  outputsRow.className = "io-row";
  for (const out of recipe.outputs) {
    outputsRow.append(itemPill(out.item, out.qty, ctx, {}));
  }
  card.append(labeledRow("Produz:", outputsRow));

  if (!ok) {
    const reasonsBox = document.createElement("div");
    reasonsBox.className = "req-line missing";
    reasonsBox.textContent = reasons[0] + (reasons.length > 1 ? ` (+${reasons.length - 1} outro(s))` : "");
    card.append(reasonsBox);
  } else if (!ctx.engine.stationHasFreeSlot(recipe.station)) {
    const busyBox = document.createElement("div");
    busyBox.className = "req-line";
    busyBox.textContent = "Estação ocupada — vai entrar na fila e começar automaticamente depois.";
    card.append(busyBox);
  }

  const willQueue = ok && !ctx.engine.stationHasFreeSlot(recipe.station);
  const btn = document.createElement("button");
  btn.className = "action-btn";
  btn.textContent = willQueue ? "Adicionar à Fila" : "Produzir";
  btn.disabled = !ok;
  btn.addEventListener("click", () => {
    const result = ctx.engine.startCraft(recipe.id);
    if (!result.ok) {
      alert("Não foi possível iniciar:\n" + result.reasons.join("\n"));
    }
    ctx.refreshAll();
  });
  card.append(btn);

  const automationModules = ctx.data.items.filter(
    (it) => it.consumable && it.consumable.effect === "batch_craft" && ctx.state.hasConsumableCharge(it.id)
  );
  for (const modItem of automationModules) {
    const batchSize = modItem.consumable.batchSize || 1;
    const maxDepth = modItem.consumable.maxDepth;
    const depthNote = Number.isFinite(maxDepth) ? ` (resolve até ${maxDepth} nível(is) de dependência)` : "";
    const autoBtn = document.createElement("button");
    autoBtn.className = "action-btn secondary";
    autoBtn.style.marginLeft = "0.5rem";
    autoBtn.textContent = `Automatizar x${batchSize} (${modItem.name})`;
    autoBtn.title = `Usa 1 ${modItem.name} para produzir ${batchSize}x esta receita, resolvendo sozinho qualquer insumo em falta a partir do que você já tem${depthNote}.`;
    autoBtn.addEventListener("click", () => {
      const result = ctx.engine.useAutomationModule(modItem.id, recipe.id);
      if (!result.ok) {
        alert("Não foi possível automatizar:\n" + result.reasons.join("\n"));
      } else {
        alert(`Plano montado: ${result.distinctRecipes} receita(s) e ${result.totalPlanned} tarefa(s) programadas — vão sendo iniciadas sozinhas conforme os recursos ficam prontos.`);
      }
      ctx.refreshAll();
    });
    card.append(autoBtn);
  }

  return card;
}

function labeledRow(label, rowEl) {
  const wrap = document.createElement("div");
  const lbl = document.createElement("div");
  lbl.className = "req-line";
  lbl.textContent = label;
  wrap.append(lbl, rowEl);
  return wrap;
}
