// O registro não tem limite de tamanho (guarda do início ao fim da
// partida), então reconstruir todas as linhas do zero a cada evento ficaria
// lento com o tempo. `renderLogView` faz a construção completa (ex: ao abrir
// a aba); `updateLogView` só insere as linhas novas no topo, sem mexer nas
// que já existem.

export function renderLogView(container, ctx) {
  buildFullLog(container, ctx.state.log);
}

/** Atualização leve: insere só as entradas novas (chamada quando a aba já está aberta e algo mudou). */
export function updateLogView(container, ctx) {
  const log = ctx.state.log;
  const renderedCount = Number(container.dataset.renderedCount || 0);

  // Reconstrói tudo se o log encolheu (save diferente carregado) ou a view ainda não tem linhas de verdade.
  if (log.length < renderedCount || container.querySelector(".empty-state")) {
    buildFullLog(container, log);
    return;
  }

  const newCount = log.length - renderedCount;
  if (newCount <= 0) return;

  const frag = document.createDocumentFragment();
  for (let i = 0; i < newCount; i++) frag.append(buildLogLine(log[i]));
  container.prepend(frag);
  container.dataset.renderedCount = String(log.length);
}

function buildFullLog(container, log) {
  container.innerHTML = "";
  if (!log.length) {
    container.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Nenhum evento ainda." }));
    container.dataset.renderedCount = "0";
    return;
  }
  const frag = document.createDocumentFragment();
  for (const entry of log) frag.append(buildLogLine(entry));
  container.append(frag);
  container.dataset.renderedCount = String(log.length);
}

function buildLogLine(entry) {
  const line = document.createElement("div");
  line.className = "log-line";
  const time = new Date(entry.time).toLocaleTimeString("pt-BR");
  line.textContent = `[${time}] ${entry.message}`;
  return line;
}
