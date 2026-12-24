import { formatTime } from "./helpers.js";
import * as NotificationManager from "../core/NotificationManager.js";

export function renderQueueView(container, ctx) {
  container.innerHTML = "";
  container.append(buildNotificationToggle());

  const jobs = ctx.engine.getQueue();

  if (!jobs.length) {
    container.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Nenhum crafting em andamento. Vá até Coleta ou Receitas para iniciar um." }));
    return;
  }

  for (const job of jobs) {
    container.append(buildJobCard(job, ctx));
  }
}

/** Controle pra ligar/desligar o aviso por notificação do navegador quando uma receita terminar. */
function buildNotificationToggle() {
  const wrap = document.createElement("div");
  wrap.className = "filter-bar";
  wrap.style.marginBottom = "0.75rem";

  const label = document.createElement("label");
  label.style.display = "flex";
  label.style.alignItems = "center";
  label.style.gap = "0.5rem";
  label.style.cursor = "pointer";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";

  const text = document.createElement("span");
  text.className = "req-line";

  function refreshText() {
    if (!NotificationManager.isSupported()) {
      text.textContent = "Seu navegador não suporta notificações.";
      checkbox.checked = false;
      checkbox.disabled = true;
    } else if (NotificationManager.permission() === "denied") {
      text.textContent = "Notificações bloqueadas nas configurações do navegador para este site — permita manualmente lá se quiser ativar.";
      checkbox.checked = false;
      checkbox.disabled = true;
    } else {
      text.textContent = "Avisar por notificação do navegador quando uma receita terminar. Só dispara se a aba não estiver em foco — e em celular, navegadores costumam pausar a aba em segundo plano, então o aviso chega assim que você reabrir, não necessariamente enquanto está fora.";
      checkbox.checked = NotificationManager.isEnabled();
      checkbox.disabled = false;
    }
  }
  refreshText();

  checkbox.addEventListener("change", async () => {
    if (checkbox.checked) {
      const perm = await NotificationManager.enable();
      if (perm !== "granted") refreshText();
    } else {
      NotificationManager.disable();
    }
  });

  label.append(checkbox, text);
  wrap.append(label);
  return wrap;
}

function buildJobCard(job, ctx) {
  const card = document.createElement("div");
  card.className = "job-card";
  card.dataset.jobId = job.id;
  card.dataset.status = job.status;

  const top = document.createElement("div");
  top.className = "job-top";
  const st = ctx.data.getStation(job.station);
  const autoTag = job.exempt ? ` <span class="tier-chip" title="Isento do limite de fila: veio do Módulo de Automação">automação</span>` : "";
  top.innerHTML = `<span>${job.recipeName}${autoTag}</span><span>${st ? st.name : job.station}</span>`;
  card.append(top);

  const track = document.createElement("div");
  track.className = "progress-track";
  const fill = document.createElement("div");
  fill.className = "progress-fill";
  fill.style.width = `${(job.progress * 100).toFixed(1)}%`;
  if (job.status === "pending") fill.style.opacity = "0.35";
  track.append(fill);
  card.append(track);

  const bottom = document.createElement("div");
  bottom.className = "job-top";
  bottom.style.marginTop = "0.35rem";
  bottom.style.marginBottom = "0";
  const statusSpan = document.createElement("span");
  statusSpan.className = "req-line";
  statusSpan.textContent =
    job.status === "pending"
      ? `Na fila (posição ${job.queuePosition}) — aguardando estação liberar`
      : `Restante: ${formatTime(job.remainingMs)}`;
  const cancelBtn = document.createElement("button");
  cancelBtn.className = "action-btn danger";
  cancelBtn.textContent = "Cancelar";
  cancelBtn.addEventListener("click", () => {
    ctx.engine.cancelJob(job.id);
    ctx.refreshAll();
  });
  bottom.append(statusSpan, cancelBtn);
  card.append(bottom);

  return card;
}

/** Atualização leve chamada a cada tick, sem reconstruir todo o DOM (evita "piscar" a UI). */
export function updateQueueProgressOnly(container, ctx) {
  const jobs = ctx.engine.getQueue();
  const jobIds = new Set(jobs.map((j) => j.id));
  const existingCards = [...container.querySelectorAll(".job-card")];
  const existingIds = new Set(existingCards.map((c) => c.dataset.jobId));

  const sameSet = jobIds.size === existingIds.size && [...jobIds].every((id) => existingIds.has(id));
  const anyStatusChanged = jobs.some((j) => {
    const card = container.querySelector(`.job-card[data-job-id="${j.id}"]`);
    return !card || card.dataset.status !== j.status;
  });
  if (!sameSet || anyStatusChanged) {
    renderQueueView(container, ctx);
    return;
  }

  for (const job of jobs) {
    const card = container.querySelector(`.job-card[data-job-id="${job.id}"]`);
    if (!card) continue;
    const fill = card.querySelector(".progress-fill");
    if (fill) fill.style.width = `${(job.progress * 100).toFixed(1)}%`;
    const statusSpan = card.querySelector(".job-top:last-child span:first-child");
    if (statusSpan) {
      statusSpan.textContent =
        job.status === "pending"
          ? `Na fila (posição ${job.queuePosition}) — aguardando estação liberar`
          : `Restante: ${formatTime(job.remainingMs)}`;
    }
  }
}
