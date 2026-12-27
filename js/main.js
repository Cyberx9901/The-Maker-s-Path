import { DataStore } from "./core/DataStore.js";
import { GameState } from "./core/GameState.js";
import { CraftingEngine } from "./core/CraftingEngine.js";
import { ProductionTree } from "./core/ProductionTree.js";
import * as SaveManager from "./core/SaveManager.js";
import * as NotificationManager from "./core/NotificationManager.js";

import { renderGatherView } from "./ui/GatherView.js";
import { renderCraftingView } from "./ui/CraftingView.js";
import { renderStationsView } from "./ui/StationsView.js";
import { renderQueueView, updateQueueProgressOnly } from "./ui/QueueView.js";
import { renderInventoryView } from "./ui/InventoryView.js";
import { renderSearchView } from "./ui/SearchView.js";
import { renderLogView, updateLogView } from "./ui/LogView.js";
import { renderSaveView } from "./ui/SaveView.js";
import { renderItemDetail } from "./ui/ItemDetail.js";
import { formatDuration } from "./ui/helpers.js";

async function bootstrap() {
  const data = new DataStore();
  await data.load("data");

  const state = new GameState(data);
  const engine = new CraftingEngine(data, state);
  const tree = new ProductionTree(data);

  let offlineSummary = null;
  let offlineMs = 0;
  const existingSave = SaveManager.loadFromLocalStorage();
  if (existingSave) {
    SaveManager.applyState(existingSave, data, state, engine);
    offlineMs = Date.now() - new Date(existingSave.savedAt).getTime();
    if (offlineMs > 1000) {
      const summary = engine.fastForwardOffline(offlineMs);
      if (summary.completedCount > 0) {
        state.addLog(
          `Bem-vindo de volta! Você ficou offline por ${formatDuration(offlineMs)} — ${summary.completedCount} tarefa(s) da fila de produção foram concluídas automaticamente nesse tempo.`
        );
        offlineSummary = summary;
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
    if (pane) renderPanePreservingFocus(pane, ctx);
    updateTopBar();
    updateQueueBadge();
  }

  // Um job concluindo em segundo plano (ou qualquer refreshAll) força um
  // re-render completo da aba ativa — o que normalmente destruiria e
  // recriaria um campo de texto que o jogador esteja digitando, tirando o
  // foco a cada tecla. Aqui guardamos qual input tinha foco (por placeholder,
  // que é estável entre re-renders) e devolvemos o foco + posição do cursor
  // depois de redesenhar.
  function renderPanePreservingFocus(pane, ctx) {
    const active = document.activeElement;
    let restore = null;
    if (active && pane.el.contains(active) && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
      restore = { placeholder: active.placeholder, selStart: active.selectionStart, selEnd: active.selectionEnd };
    }
    pane.render(pane.el, ctx);
    if (restore) {
      const candidate = [...pane.el.querySelectorAll("input, textarea")].find((el) => el.placeholder === restore.placeholder);
      if (candidate) {
        candidate.focus();
        if (typeof restore.selStart === "number") {
          try { candidate.setSelectionRange(restore.selStart, restore.selEnd); } catch { /* alguns tipos de input não suportam */ }
        }
      }
    }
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

  // --- resumo de produção offline (se houver, mostra assim que o jogo carrega) ---
  if (offlineSummary) {
    modalBody.innerHTML = "";
    modalBody.append(buildOfflineSummaryNode(offlineSummary, offlineMs, data));
    modal.classList.remove("hidden");
  }


  // --- salvamento automático ---
  const autosave = () => SaveManager.saveToLocalStorage(state, engine);
  engine.onChange(autosave);
  setInterval(autosave, 5000);
  window.addEventListener("beforeunload", autosave);
  window.addEventListener("pagehide", autosave);

  // --- notificação do navegador ao concluir uma receita ---
  engine.onJobComplete((job, recipe) => {
    const outputsText = recipe.outputs
      .map((o) => `${o.qty}x ${data.getItem(o.item)?.name || o.item}`)
      .join(", ");
    NotificationManager.notifyRecipeComplete(recipe.name, outputsText);
  });

  // --- loop de atualização ---
  // Usamos setInterval (tempo real, via Date.now()) em vez de
  // requestAnimationFrame: a maioria dos navegadores pausa o rAF por completo
  // quando a aba vai para segundo plano, o que faria a produção parar de
  // avançar assim que o jogador trocasse de aba/minimizasse a janela — e
  // nunca teria como notificar a conclusão de nada nesse caso. setInterval
  // continua rodando em segundo plano (só com a frequência reduzida pelo
  // navegador), então a fila segue avançando e a notificação dispara.
  let lastTick = Date.now();
  function tickLoop() {
    const now = Date.now();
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
      // uma receita concluiu: se a aba ativa depende de inventário/estações, atualiza.
      // O Registro ganha uma atualização leve própria (só insere as linhas novas) porque,
      // sem limite de tamanho, reconstruir a lista inteira a cada evento ficaria lento.
      if (activeTab === "log") updateLogView(panes.log.el, ctx);
      else if (activeTab !== "queue") renderActiveTab();
    }
  }
  setInterval(tickLoop, 250);

  renderActiveTab();
}

function buildOfflineSummaryNode(summary, offlineMs, data) {
  const wrap = document.createElement("div");

  const title = document.createElement("h2");
  title.style.margin = "0 0 0.5rem";
  title.textContent = "Bem-vindo de volta!";
  wrap.append(title);

  const p = document.createElement("p");
  p.textContent = `Você ficou offline por ${formatDuration(offlineMs)}. Nesse tempo, ${summary.completedCount} tarefa(s) da fila de produção foram concluídas automaticamente:`;
  wrap.append(p);

  const ul = document.createElement("ul");
  ul.className = "used-in-list";
  for (const [itemId, qty] of summary.producedItems.entries()) {
    const item = data.getItem(itemId);
    const li = document.createElement("li");
    li.textContent = `+${qty}x ${item ? item.name : itemId}`;
    ul.append(li);
  }
  wrap.append(ul);

  return wrap;
}

bootstrap().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<pre style="color:#e06c6c;padding:2rem;">Erro ao carregar o jogo:\n${err.stack || err}</pre>`;
});
