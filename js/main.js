import { DataStore } from "./core/DataStore.js";
import { GameState } from "./core/GameState.js";
import { CraftingEngine } from "./core/CraftingEngine.js";
import { ProductionTree } from "./core/ProductionTree.js";
import * as SaveManager from "./core/SaveManager.js";

import { renderGatherView } from "./ui/GatherView.js";
import { renderCraftingView } from "./ui/CraftingView.js";
import { renderStationsView } from "./ui/StationsView.js";
import { renderQueueView, updateQueueProgressOnly } from "./ui/QueueView.js";
import { renderInventoryView } from "./ui/InventoryView.js";
import { renderSearchView } from "./ui/SearchView.js";
import { renderLogView } from "./ui/LogView.js";
import { renderSaveView } from "./ui/SaveView.js";
import { renderItemDetail } from "./ui/ItemDetail.js";
import { formatDuration } from "./ui/helpers.js";

async function bootstrap() {
  const data = new DataStore();
  await data.load("data");

  const state = new GameState(data);
  const engine = new CraftingEngine(data, state);
  const tree = new ProductionTree(data);

  const existingSave = SaveManager.loadFromLocalStorage();
  if (existingSave) {
    SaveManager.applyState(existingSave, data, state, engine);
    const offlineMs = Date.now() - new Date(existingSave.savedAt).getTime();
    if (offlineMs > 1000) {
      const { completedCount } = engine.fastForwardOffline(offlineMs);
      if (completedCount > 0) {
        state.addLog(
          `Bem-vindo de volta! Você ficou offline por ${formatDuration(offlineMs)} — ${completedCount} tarefa(s) da fila de produção foram concluídas automaticamente nesse tempo.`
        );
      }
    }
  }

  const ctx = {
    data,
    state,
    engine,
    tree,
    openItem: openItemModal,
    refreshAll: () => renderActiveTab(true),
  };

  const panes = {
    gather: { el: document.getElementById("tab-gather"), render: renderGatherView },
    crafting: { el: document.getElementById("tab-crafting"), render: renderCraftingView },
    stations: { el: document.getElementById("tab-stations"), render: renderStationsView },
    queue: { el: document.getElementById("tab-queue"), render: renderQueueView },
    inventory: { el: document.getElementById("tab-inventory"), render: renderInventoryView },
    search: { el: document.getElementById("tab-search"), render: renderSearchView },
    log: { el: document.getElementById("tab-log"), render: renderLogView },
    save: { el: document.getElementById("tab-save"), render: renderSaveView },
  };

  let activeTab = "gather";

  function renderActiveTab(force = false) {
    const pane = panes[activeTab];
    if (pane) pane.render(pane.el, ctx);
    updateTopBar();
    updateQueueBadge();
  }

  function updateTopBar() {
    let itemCount = 0, totalValue = 0, totalWeight = 0;
    for (const [itemId, qty] of state.inventory.entries()) {
      if (qty <= 0) continue;
      const item = data.getItem(itemId);
      itemCount += qty;
      if (item) {
        totalValue += item.value * qty;
        totalWeight += item.weight * qty;
      }
    }
    document.getElementById("stat-items").textContent = `${itemCount} itens`;
    document.getElementById("stat-value").textContent = `${totalValue.toFixed(0)} de valor`;
    document.getElementById("stat-weight").textContent = `${totalWeight.toFixed(1)}kg de peso`;
  }

  function updateQueueBadge() {
    const n = engine.jobs.length;
    document.getElementById("queue-badge").textContent = n > 0 ? String(n) : "";
  }

  // --- abas ---
  for (const btn of document.querySelectorAll(".tab-btn")) {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      activeTab = btn.dataset.tab;
      document.getElementById(`tab-${activeTab}`).classList.add("active");
      renderActiveTab();
    });
  }

  // --- modal de item ---
  const modal = document.getElementById("item-modal");
  const modalBody = document.getElementById("item-modal-body");
  function openItemModal(itemId) {
    modalBody.innerHTML = "";
    modalBody.append(renderItemDetail(itemId, ctx));
    modal.classList.remove("hidden");
  }
  document.getElementById("item-modal-close").addEventListener("click", () => modal.classList.add("hidden"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.add("hidden"); });

  // --- controle de velocidade ---
  for (const btn of document.querySelectorAll(".speed-btn")) {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".speed-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      engine.timeScale = Number(btn.dataset.speed);
    });
  }
  // reflete a velocidade restaurada do save (se diferente do padrão 1x)
  document.querySelectorAll(".speed-btn").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.speed) === engine.timeScale);
  });

  // --- salvamento automático ---
  const autosave = () => SaveManager.saveToLocalStorage(state, engine);
  engine.onChange(autosave);
  setInterval(autosave, 5000);
  window.addEventListener("beforeunload", autosave);
  window.addEventListener("pagehide", autosave);

  // --- loop de atualização ---
  let lastTick = performance.now();
  function frame(now) {
    const dt = now - lastTick;
    lastTick = now;
    const before = engine.jobs.length;
    engine.tick(dt);
    if (activeTab === "queue") {
      updateQueueProgressOnly(panes.queue.el, ctx);
      updateQueueBadge();
    }
    if (engine.jobs.length !== before) {
      updateTopBar();
      updateQueueBadge();
      // uma receita concluiu: se a aba ativa depende de inventário/estações, atualiza
      if (activeTab !== "queue") renderActiveTab();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // atualização periódica leve do relógio de progresso mesmo sem mudança de jobs
  setInterval(() => {
    if (activeTab === "queue") updateQueueProgressOnly(panes.queue.el, ctx);
  }, 250);

  renderActiveTab();
}

bootstrap().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<pre style="color:#e06c6c;padding:2rem;">Erro ao carregar o jogo:\n${err.stack || err}</pre>`;
});
