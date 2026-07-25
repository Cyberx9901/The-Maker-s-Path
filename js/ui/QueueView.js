import { formatTime } from "./helpers.js";

export function renderQueueView(container, ctx) {
  container.innerHTML = "";
  const jobs = ctx.engine.getQueue();

  if (!jobs.length) {
    container.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Nenhum crafting em andamento. Vá até Coleta ou Receitas para iniciar um." }));
    return;
  }

  for (const job of jobs) {
    const recipe = ctx.data.getRecipe(job.recipeId);
    const card = document.createElement("div");
    card.className = "job-card";
    card.dataset.jobId = job.id;

    const top = document.createElement("div");
    top.className = "job-top";
    const st = ctx.data.getStation(job.station);
    top.innerHTML = `<span>${job.recipeName}</span><span>${st ? st.name : job.station}</span>`;
    card.append(top);

    const track = document.createElement("div");
    track.className = "progress-track";
    const fill = document.createElement("div");
    fill.className = "progress-fill";
    fill.style.width = `${(job.progress * 100).toFixed(1)}%`;
    track.append(fill);
    card.append(track);

    const bottom = document.createElement("div");
    bottom.className = "job-top";
    bottom.style.marginTop = "0.35rem";
    bottom.style.marginBottom = "0";
    const remainingSpan = document.createElement("span");
    remainingSpan.className = "req-line";
    remainingSpan.textContent = `Restante: ${formatTime(job.remainingMs)}`;
    const cancelBtn = document.createElement("button");
    cancelBtn.className = "action-btn danger";
    cancelBtn.textContent = "Cancelar";
    cancelBtn.addEventListener("click", () => {
      ctx.engine.cancelJob(job.id);
      ctx.refreshAll();
    });
    bottom.append(remainingSpan, cancelBtn);
    card.append(bottom);

    container.append(card);
  }
}

/** Atualização leve chamada a cada tick, sem reconstruir todo o DOM (evita "piscar" a UI). */
export function updateQueueProgressOnly(container, ctx) {
  const jobs = ctx.engine.getQueue();
  const jobIds = new Set(jobs.map((j) => j.id));
  const existingCards = [...container.querySelectorAll(".job-card")];
  const existingIds = new Set(existingCards.map((c) => c.dataset.jobId));

  const sameSet = jobIds.size === existingIds.size && [...jobIds].every((id) => existingIds.has(id));
  if (!sameSet) {
    renderQueueView(container, ctx);
    return;
  }

  for (const job of jobs) {
    const card = container.querySelector(`.job-card[data-job-id="${job.id}"]`);
    if (!card) continue;
    const fill = card.querySelector(".progress-fill");
    if (fill) fill.style.width = `${(job.progress * 100).toFixed(1)}%`;
    const remainingSpan = card.querySelector(".job-top:last-child span:first-child");
    if (remainingSpan) remainingSpan.textContent = `Restante: ${formatTime(job.remainingMs)}`;
  }
}
