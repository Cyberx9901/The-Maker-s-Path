export function formatTime(ms) {
  if (ms <= 0) return "0s";
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

/** Formata durações longas (tempo offline), incluindo dias/horas quando necessário. */
export function formatDuration(ms) {
  if (ms <= 0) return "0s";
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}min`);
  if (days === 0 && hours === 0) parts.push(`${seconds}s`);
  return parts.join(" ");
}

/** Formata um tamanho em bytes como B/KB/MB, com 1 casa decimal a partir de KB. */
export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function tierClass(tier) {
  const t = Math.min(10, Math.max(1, tier || 1));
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
