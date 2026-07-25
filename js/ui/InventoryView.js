import { categoryLabel } from "./helpers.js";

let inventoryQuery = "";

export function renderInventoryView(container, ctx) {
  container.innerHTML = "";

  const bar = document.createElement("div");
  bar.className = "filter-bar";
  const textInput = document.createElement("input");
  textInput.type = "text";
  textInput.placeholder = "Buscar no inventário...";
  textInput.value = inventoryQuery;
  bar.append(textInput);
  container.append(bar);

  const listWrap = document.createElement("div");
  container.append(listWrap);

  function draw() {
    listWrap.innerHTML = "";
    inventoryQuery = textInput.value;
    const q = textInput.value.trim().toLowerCase();
    const entries = [...ctx.state.inventory.entries()].filter(([, qty]) => qty > 0);
    const rows = entries
      .map(([itemId, qty]) => ({ item: ctx.data.getItem(itemId), qty }))
      .filter((row) => row.item)
      .filter((row) => !q || row.item.name.toLowerCase().includes(q))
      .sort((a, b) => a.item.name.localeCompare(b.item.name));

    if (!rows.length) {
      listWrap.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Inventário vazio. Comece coletando matérias-primas na aba Coleta." }));
      return;
    }

    const byCategory = new Map();
    for (const row of rows) {
      const cat = row.item.category;
      if (!byCategory.has(cat)) byCategory.set(cat, []);
      byCategory.get(cat).push(row);
    }

    for (const [cat, items] of [...byCategory.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const heading = document.createElement("div");
      heading.className = "section-heading";
      heading.textContent = `${categoryLabel(cat)} (${items.length})`;
      listWrap.append(heading);

      const grid = document.createElement("div");
      grid.className = "grid";
      for (const { item, qty } of items) {
        const row = document.createElement("div");
        row.className = "inv-item";
        const durabilityInfo = item.tool ? renderDurabilitySummary(ctx, item.id) : "";
        const chargesInfo = item.consumable ? renderChargesSummary(ctx, item.id) : "";
        const label = document.createElement("span");
        label.innerHTML = `${item.name}${durabilityInfo}${chargesInfo}`;
        const qtySpan = document.createElement("span");
        qtySpan.className = "inv-qty";
        qtySpan.textContent = `x${qty}`;
        row.append(label);
        if (item.consumable && item.consumable.effect === "queue_boost") {
          const useBtn = document.createElement("button");
          useBtn.className = "action-btn secondary";
          useBtn.style.marginRight = "0.5rem";
          useBtn.textContent = "Usar";
          useBtn.disabled = !ctx.state.hasConsumableCharge(item.id);
          useBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const result = ctx.engine.useProductionCatalyst(item.id);
            if (!result.ok) alert(result.reasons.join("\n"));
            ctx.refreshAll();
          });
          row.append(useBtn);
        }
        row.append(qtySpan);
        row.addEventListener("click", () => ctx.openItem(item.id));
        grid.append(row);
      }
      listWrap.append(grid);
    }
  }

  textInput.addEventListener("input", draw);
  draw();
}

function renderDurabilitySummary(ctx, itemId) {
  const instances = ctx.state.toolInstances.get(itemId) || [];
  if (!instances.length) return "";
  const avg = Math.round(instances.reduce((s, i) => s + i.durability, 0) / instances.length);
  const max = instances[0]?.maxDurability ?? avg;
  return ` <span class="req-line" style="display:inline">(dur. média ${avg}/${max})</span>`;
}

function renderChargesSummary(ctx, itemId) {
  const totalCharges = ctx.state.getConsumableCharges(itemId);
  const item = ctx.data.getItem(itemId);
  const maxCharges = item?.consumable?.charges ?? totalCharges;
  return ` <span class="req-line" style="display:inline">(${totalCharges} carga(s) de ${maxCharges})</span>`;
}
