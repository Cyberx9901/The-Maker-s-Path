import * as SaveManager from "../core/SaveManager.js";
import { formatBytes } from "./helpers.js";

// `ctx.refreshAll()` re-renderiza esta própria aba do zero, então qualquer
// mensagem de status guardada só numa variável local do render anterior se
// perderia. Guardamos aqui fora, no escopo do módulo, pra sobreviver ao
// re-render disparado logo depois de carregar um save.
let pendingImportMessage = null;

export function renderSaveView(container, ctx) {
  container.innerHTML = "";

  const info = document.createElement("p");
  info.className = "desc";
  info.textContent = "O progresso é salvo automaticamente no navegador (localStorage) a cada poucos segundos. Use as opções abaixo para levar seu save para outro navegador/dispositivo ou guardá-lo em outro lugar.";
  container.append(info);

  const saved = SaveManager.loadFromLocalStorage();
  const statusLine = document.createElement("p");
  statusLine.className = "req-line";
  statusLine.textContent = saved
    ? `Último save automático: ${new Date(saved.savedAt).toLocaleString("pt-BR")}`
    : "Nenhum save automático encontrado ainda neste navegador.";
  container.append(statusLine);

  if (saved) {
    const sizeLine = document.createElement("p");
    sizeLine.className = "req-line";
    sizeLine.textContent = `Espaço ocupado no navegador: ${formatBytes(SaveManager.getSavedSizeBytes())}`;
    container.append(sizeLine);
  }

  const exportHeading = document.createElement("div");
  exportHeading.className = "section-heading";
  exportHeading.textContent = "Exportar Save";
  container.append(exportHeading);

  const exportRow = document.createElement("div");
  exportRow.className = "filter-bar";

  const downloadBtn = document.createElement("button");
  downloadBtn.className = "action-btn";
  downloadBtn.textContent = "Baixar Save (.json)";
  downloadBtn.addEventListener("click", () => {
    SaveManager.downloadSaveFile(ctx.state, ctx.engine);
  });

  const copyBtn = document.createElement("button");
  copyBtn.className = "action-btn secondary";
  copyBtn.textContent = "Copiar Save (Base64)";
  copyBtn.addEventListener("click", async () => {
    const b64 = SaveManager.toBase64(ctx.state, ctx.engine);
    try {
      await navigator.clipboard.writeText(b64);
      flashMessage(copyMsg, "Copiado para a área de transferência!", false);
    } catch {
      exportArea.value = b64;
      flashMessage(copyMsg, "Não deu pra copiar automaticamente — o texto foi colocado na caixa abaixo pra você copiar manualmente.", true);
    }
  });

  exportRow.append(downloadBtn, copyBtn);
  container.append(exportRow);

  const copyMsg = document.createElement("p");
  copyMsg.className = "req-line";
  container.append(copyMsg);

  const exportArea = document.createElement("textarea");
  exportArea.readOnly = true;
  exportArea.placeholder = "O save em base64 aparece aqui depois de clicar em \"Copiar Save\" (caso a cópia automática falhe).";
  exportArea.style.width = "100%";
  exportArea.style.minHeight = "80px";
  exportArea.style.marginTop = "0.5rem";
  exportArea.style.background = "var(--panel-alt)";
  exportArea.style.color = "var(--text)";
  exportArea.style.border = "1px solid var(--border)";
  exportArea.style.borderRadius = "6px";
  exportArea.style.padding = "0.5rem";
  exportArea.style.fontFamily = "monospace";
  exportArea.style.fontSize = "0.75rem";
  container.append(exportArea);

  const importHeading = document.createElement("div");
  importHeading.className = "section-heading";
  importHeading.textContent = "Carregar Save";
  container.append(importHeading);

  const importInfo = document.createElement("p");
  importInfo.className = "desc";
  importInfo.textContent = "Cole aqui o conteúdo de um save (o texto base64 copiado, ou o conteúdo do arquivo .json baixado) e clique em Carregar.";
  container.append(importInfo);

  const importArea = document.createElement("textarea");
  importArea.placeholder = "Cole o save aqui...";
  importArea.style.width = "100%";
  importArea.style.minHeight = "100px";
  importArea.style.background = "var(--panel-alt)";
  importArea.style.color = "var(--text)";
  importArea.style.border = "1px solid var(--border)";
  importArea.style.borderRadius = "6px";
  importArea.style.padding = "0.5rem";
  importArea.style.fontFamily = "monospace";
  importArea.style.fontSize = "0.75rem";
  container.append(importArea);

  const importRow = document.createElement("div");
  importRow.className = "filter-bar";
  const loadBtn = document.createElement("button");
  loadBtn.className = "action-btn";
  loadBtn.textContent = "Carregar Save";
  loadBtn.addEventListener("click", () => {
    try {
      const parsed = SaveManager.parseSaveText(importArea.value);
      SaveManager.applyState(parsed, ctx.data, ctx.state, ctx.engine);
      SaveManager.saveToLocalStorage(ctx.state, ctx.engine);
      pendingImportMessage = { text: "Save carregado com sucesso!", isError: false };
      ctx.refreshAll();
    } catch (err) {
      flashMessage(importMsg, err.message || "Não foi possível carregar esse save.", true);
    }
  });
  importRow.append(loadBtn);
  container.append(importRow);

  const importMsg = document.createElement("p");
  importMsg.className = "req-line";
  container.append(importMsg);

  if (pendingImportMessage) {
    flashMessage(importMsg, pendingImportMessage.text, pendingImportMessage.isError);
    pendingImportMessage = null;
  }
}

function flashMessage(el, text, isError) {
  el.textContent = text;
  el.classList.toggle("missing", !!isError);
  el.classList.toggle("ok", !isError);
}
