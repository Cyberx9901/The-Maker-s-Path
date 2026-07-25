export function renderLogView(container, ctx) {
  container.innerHTML = "";
  if (!ctx.state.log.length) {
    container.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Nenhum evento ainda." }));
    return;
  }
  for (const entry of ctx.state.log) {
    const line = document.createElement("div");
    line.className = "log-line";
    const time = new Date(entry.time).toLocaleTimeString("pt-BR");
    line.textContent = `[${time}] ${entry.message}`;
    container.append(line);
  }
}
