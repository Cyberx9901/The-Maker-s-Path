import { categoryLabel, formatTime, tierClass } from "./helpers.js";

/** Painel completo de um item: descrição, atributos, árvore "como criar" e lista "usado em". */
export function renderItemDetail(itemId, ctx) {
  const item = ctx.data.getItem(itemId);
  const wrap = document.createElement("div");
  if (!item) {
    wrap.textContent = `Item desconhecido: ${itemId}`;
    return wrap;
  }

  const title = document.createElement("h2");
  title.style.margin = "0 0 0.2rem";
  title.textContent = item.name;
  wrap.append(title);

  const catLine = document.createElement("div");
  catLine.className = "desc";
  catLine.textContent = `${categoryLabel(item.category)}${item.subcategory ? " · " + item.subcategory : ""}`;
  wrap.append(catLine);

  if (item.description) {
    const desc = document.createElement("p");
    desc.textContent = item.description;
    wrap.append(desc);
  }

  const statsLine = document.createElement("div");
  statsLine.className = "req-line";
  statsLine.textContent = `Peso: ${item.weight} · Valor: ${item.value} · Você tem: ${ctx.state.getQty(itemId)}`;
  wrap.append(statsLine);

  if (item.tool) {
    const toolLine = document.createElement("div");
    toolLine.className = "req-line";
    toolLine.textContent = `Ferramenta (tier ${item.tool.tier}) — durabilidade máxima: ${item.tool.maxDurability}`;
    wrap.append(toolLine);
  }

  if (item.tags && item.tags.length) {
    const tagsLine = document.createElement("div");
    tagsLine.className = "req-line";
    tagsLine.textContent = `Tags: ${item.tags.join(", ")}`;
    wrap.append(tagsLine);
  }

  const craftHeading = document.createElement("div");
  craftHeading.className = "section-heading";
  craftHeading.textContent = "Como criar este item";
  wrap.append(craftHeading);

  const treeRoot = ctx.tree.buildCraftTree(itemId);
  wrap.append(renderTreeNode(treeRoot, ctx, true));

  const usedHeading = document.createElement("div");
  usedHeading.className = "section-heading";
  usedHeading.textContent = "Usado em";
  wrap.append(usedHeading);

  const usedIn = ctx.tree.getUsedIn(itemId);
  if (!usedIn.length) {
    wrap.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Este item não é utilizado em nenhuma receita conhecida (produto final)." }));
  } else {
    const ul = document.createElement("ul");
    ul.className = "used-in-list";
    for (const r of usedIn) {
      const li = document.createElement("li");
      const outputsTxt = r.outputs.map((o) => `${o.qty}x ${ctx.data.getItem(o.item)?.name ?? o.item}`).join(", ");
      li.innerHTML = `<strong>${r.name}</strong> <span class="req-line">→ produz ${outputsTxt} (${ctx.data.getStation(r.station)?.name ?? r.station})</span>`;
      ul.append(li);
    }
    wrap.append(ul);
  }

  return wrap;
}

function renderTreeNode(node, ctx, isRoot = false) {
  const container = document.createElement("div");
  if (!isRoot) container.className = "tree-node";

  if (node.missing) {
    container.append(Object.assign(document.createElement("div"), { className: "empty-state", textContent: "Item não encontrado." }));
    return container;
  }
  if (node.cyclic) {
    container.append(Object.assign(document.createElement("div"), { className: "req-line", textContent: "(já mostrado acima — ciclo evitado)" }));
    return container;
  }
  if (node.depthLimited) {
    container.append(Object.assign(document.createElement("div"), { className: "req-line", textContent: "(cadeia muito profunda, veja o item diretamente para continuar)" }));
    return container;
  }
  if (!node.recipes.length) {
    container.append(Object.assign(document.createElement("div"), { className: "req-line", textContent: "Nenhuma receita conhecida produz este item." }));
    return container;
  }

  for (const entry of node.recipes) {
    const recipeBlock = document.createElement("div");
    recipeBlock.className = "tree-recipe";

    const stationEl = ctx.data.getStation(entry.recipe.station);
    const summary = document.createElement("div");
    summary.innerHTML = `<span class="tree-recipe-name">${entry.recipe.name}</span> — ${stationEl ? stationEl.name : entry.recipe.station} · ${formatTime(entry.recipe.time * 1000)} <span class="tier-chip ${tierClass(entry.recipe.tier)}">Tier ${entry.recipe.tier}</span>`;
    recipeBlock.append(summary);

    if (entry.tools.length) {
      const toolsLine = document.createElement("div");
      toolsLine.className = "req-line";
      toolsLine.textContent = "Ferramentas: " + entry.tools.map((t) => ctx.data.getItem(t)?.name ?? t).join(", ");
      recipeBlock.append(toolsLine);
    }
    if (entry.fuel.length) {
      const fuelLine = document.createElement("div");
      fuelLine.className = "req-line";
      fuelLine.textContent = "Combustível: " + entry.fuel.map((f) => `${f.qty}x ${ctx.data.getItem(f.itemId)?.name ?? f.itemId}`).join(", ");
      recipeBlock.append(fuelLine);
    }

    for (let i = 0; i < entry.inputs.length; i++) {
      const inputNode = entry.inputs[i];
      const inputRecipe = entry.recipe.inputs[i];
      const label = document.createElement("div");
      label.className = "tree-item-label";
      const itemName = ctx.data.getItem(inputNode.itemId)?.name ?? inputNode.itemId;
      label.textContent = `${inputRecipe.qty}x ${itemName}`;
      label.addEventListener("click", () => ctx.openItem(inputNode.itemId));
      recipeBlock.append(label);
      recipeBlock.append(renderTreeNode(inputNode, ctx));
    }

    container.append(recipeBlock);
  }

  return container;
}
