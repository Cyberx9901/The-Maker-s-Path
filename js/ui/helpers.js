export function formatTime(ms) {
  if (ms <= 0) return "0s";
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function tierClass(tier) {
  const t = Math.min(6, Math.max(1, tier || 1));
  return `tier-${t}`;
}

export function el(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

/** Pequena "pílula" clicável representando item+quantidade, usada em listas de insumo/saída. */
export function itemPill(itemId, qty, ctx, { haveEnough } = {}) {
  const item = ctx.data.getItem(itemId);
  const name = item ? item.name : itemId;
  const span = document.createElement("span");
  span.className = "io-pill" + (haveEnough === true ? " have" : haveEnough === false ? " missing-pill" : "");
  span.textContent = `${qty}x ${name}`;
  span.title = item ? item.description : itemId;
  span.addEventListener("click", (e) => {
    e.stopPropagation();
    ctx.openItem(itemId);
  });
  return span;
}

export function stationName(ctx, stationId) {
  const st = ctx.data.getStation(stationId);
  return st ? st.name : stationId;
}

export function categoryLabel(cat) {
  const labels = {
    raw_material: "Matéria-Prima",
    material: "Material Processado",
    component: "Componente",
    tool: "Ferramenta",
    equipment: "Equipamento",
    food: "Alimento",
    consumable: "Consumível",
    fuel: "Combustível",
    furniture: "Mobília",
    building_part: "Parte de Construção",
    building: "Construção",
    station: "Estação",
    machine: "Máquina",
    machine_part: "Peça de Máquina",
    trophy: "Troféu / Raro",
  };
  return labels[cat] || cat;
}
