import { formatTime } from "./helpers.js";

export function renderQueueView(container, ctx) {
  container.innerHTML = "";
  const jobs = ctx.engine.getQueue();

  if (!jobs.length) {
    container.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Nenhum crafting em andamento. Vá até Coleta ou Receitas para iniciar um." }));
    return;
  }

  for (const job of jobs) {
    container.append(buildJobCard(job, ctx));
  }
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
