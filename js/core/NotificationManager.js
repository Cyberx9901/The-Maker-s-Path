// Notificações do navegador quando uma receita termina. A preferência
// (ligado/desligado) fica salva à parte do save do jogador, direto no
// localStorage: é uma configuração do navegador/dispositivo, não do
// progresso do personagem, então não precisa viajar com o save exportado.
const PREF_KEY = "makers_path_notifications_enabled";

export function isSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

/** Preferência do jogador (independe de o navegador já ter concedido a permissão ou não). */
export function isEnabled() {
  return isSupported() && localStorage.getItem(PREF_KEY) === "1";
}

export function permission() {
  return isSupported() ? Notification.permission : "unsupported";
}

/** Pede a permissão do navegador (se ainda não decidida) e, se concedida, liga a preferência. Retorna o status final. */
export async function enable() {
  if (!isSupported()) return "unsupported";
  let perm = Notification.permission;
  if (perm === "default") {
    perm = await Notification.requestPermission();
  }
  if (perm === "granted") localStorage.setItem(PREF_KEY, "1");
  return perm;
}

export function disable() {
  if (isSupported()) localStorage.setItem(PREF_KEY, "0");
}

/**
 * Mostra uma notificação de receita concluída — só se o jogador ligou a
 * preferência, o navegador concedeu permissão, e a aba não está visível no
 * momento (se o jogador está olhando a tela, a UI já mostra que terminou).
 */
export function notifyRecipeComplete(recipeName, outputsText) {
  if (!isEnabled() || Notification.permission !== "granted") return;
  if (document.visibilityState === "visible") return;
  try {
    const n = new Notification("Receita concluída — O Caminho do Artesão", {
      body: outputsText ? `${recipeName} (+${outputsText})` : recipeName,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch (err) {
    console.error("Falha ao mostrar notificação:", err);
  }
}
