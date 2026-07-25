import { renderItemDetail } from "./ItemDetail.js";

let lastSelectedId = null;
let searchQuery = "";

export function renderSearchView(container, ctx) {
  container.innerHTML = "";

  const layout = document.createElement("div");
  layout.className = "search-layout";

  const listPane = document.createElement("div");
  listPane.className = "search-list";

  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Buscar item (ex: trigo, ferro, pão...)";
  input.style.width = "100%";
  input.style.marginBottom = "0.6rem";
  input.value = searchQuery;
  listPane.append(input);

  const resultsBox = document.createElement("div");
  listPane.append(resultsBox);

  const detailPane = document.createElement("div");
  detailPane.className = "search-detail";

  function showItem(itemId) {
    lastSelectedId = itemId;
    detailPane.innerHTML = "";
    detailPane.append(renderItemDetail(itemId, { ...ctx, openItem: showItem }));
  }

  function drawResults() {
    searchQuery = input.value;
    const q = input.value.trim().toLowerCase();
    resultsBox.innerHTML = "";
    const items = ctx.data.items
      .filter((i) => !q || i.name.toLowerCase().includes(q) || i.id.includes(q))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 150);
    for (const item of items) {
      const row = document.createElement("div");
      row.className = "search-result";
      row.textContent = item.name;
      row.addEventListener("click", () => showItem(item.id));
      resultsBox.append(row);
    }
    if (!items.length) {
      resultsBox.append(Object.assign(document.createElement("div"), { className: "empty-state", textContent: "Nenhum item encontrado." }));
    }
  }

  input.addEventListener("input", drawResults);
  drawResults();

  layout.append(listPane, detailPane);
  container.append(layout);

  if (lastSelectedId && ctx.data.getItem(lastSelectedId)) {
    showItem(lastSelectedId);
  } else {
    detailPane.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Escolha um item na lista à esquerda para ver como criá-lo e onde ele é usado." }));
  }
}
