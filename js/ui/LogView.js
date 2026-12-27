import * as SaveManager from "../core/SaveManager.js";

// O registro não tem limite de tamanho (guarda do início ao fim da
// partida), então reconstruir todas as linhas do zero a cada evento ficaria
// lento com o tempo. `renderLogView` faz a construção completa (ex: ao abrir
// a aba); `updateLogView` só insere as linhas novas no topo, sem mexer nas
// que já existem. O botão "Limpar Registro" dá ao jogador controle manual
// sobre o tamanho do histórico, já que ele não tem corte automático.

export function renderLogView(container, ctx) {
  container.innerHTML = "";
  container.append(buildClearButton(ctx));

  const lines = document.createElement("div");
  lines.className = "log-lines";
  container.append(lines);

  buildFullLog(lines, ctx.state.log);
}

/** Atualização leve: insere só as entradas novas (chamada quando a aba já está aberta e algo mudou). */
export function updateLogView(container, ctx) {
  const lines = container.querySelector(".log-lines");
  if (!lines) {
    renderLogView(container, ctx);
    return;
  }

  const log = ctx.state.log;
  const renderedCount = Number(lines.dataset.renderedCount || 0);

  // Reconstrói tudo se o log encolheu (save diferente carregado, ou foi limpo) ou a view ainda não tem linhas de verdade.
  if (log.length < renderedCount || lines.querySelector(".empty-state")) {
    buildFullLog(lines, log);
    return;
  }

  const newCount = log.length - renderedCount;
  if (newCount <= 0) return;

  const frag = document.createDocumentFragment();
  for (let i = 0; i < newCount; i++) frag.append(buildLogLine(log[i]));
  lines.prepend(frag);
  lines.dataset.renderedCount = String(log.length);
}

function buildClearButton(ctx) {
  const bar = document.createElement("div");
  bar.className = "filter-bar";
  bar.style.marginBottom = "0.75rem";

  const btn = document.createElement("button");
  btn.className = "action-btn danger";
  btn.textContent = "Limpar Registro";
  btn.title = "Apaga todo o histórico de eventos. Não afeta inventário, receitas, favoritas nem a fila de produção.";
  btn.addEventListener("click", () => {
    if (!ctx.state.log.length) return;
    const ok = confirm(`Apagar as ${ctx.state.log.length} entrada(s) do Registro? Isso não afeta seu progresso — só o histórico de eventos.`);
    if (!ok) return;
    ctx.state.clearLog();
    SaveManager.saveToLocalStorage(ctx.state, ctx.engine);
    ctx.refreshAll();
  });
  bar.append(btn);
  return bar;
}

function buildFullLog(lines, log) {
  lines.innerHTML = "";
  if (!log.length) {
    lines.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Nenhum evento ainda." }));
    lines.dataset.renderedCount = "0";
    return;
  }
  const frag = document.createDocumentFragment();
  for (const entry of log) frag.append(buildLogLine(entry));
  lines.append(frag);
  lines.dataset.renderedCount = String(log.length);
}

function buildLogLine(entry) {
  const line = document.createElement("div");
  line.className = "log-line";
  const time = new Date(entry.time).toLocaleTimeString("pt-BR");
  line.textContent = `[${time}] ${entry.message}`;
  return line;
}
