// Serialização do progresso do jogador: salvar/carregar do localStorage,
// exportar como arquivo .json ou string base64, e importar de volta a
// partir de texto colado (JSON puro ou base64).
const STORAGE_KEY = "makers_path_save_v1";
const SAVE_VERSION = 1;

/** Converte o estado atual (GameState + CraftingEngine) num objeto plano serializável. */
export function captureState(state, engine) {
  return {
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    inventory: [...state.inventory.entries()],
    stationsBuilt: [...state.stationsBuilt.entries()],
    toolInstances: Object.fromEntries(
      [...state.toolInstances.entries()].map(([id, list]) => [
        id,
        list.map((i) => ({ durability: i.durability, maxDurability: i.maxDurability })),
      ])
    ),
    consumableInstances: Object.fromEntries(
      [...state.consumableInstances.entries()].map(([id, list]) => [
        id,
        list.map((i) => ({ charges: i.charges, maxCharges: i.maxCharges })),
      ])
    ),
    // expiresAt já é um timestamp absoluto (Date.now() + duração), então
    // sobrevive corretamente a qualquer tempo offline sem tratamento especial.
    activeBoosts: state.activeBoosts,
    discoveredRecipes: [...state.discoveredRecipes],
    favoriteRecipes: [...state.favoriteRecipes],
    log: state.log.slice(0, 50),
    jobs: engine.jobs.map((j) => ({
      recipeId: j.recipeId,
      station: j.station,
      totalTimeMs: j.totalTimeMs,
      elapsedMs: j.elapsedMs,
      status: j.status,
      exempt: !!j.exempt,
    })),
    pendingAutomationSteps: engine.pendingAutomationSteps,
  };
}

/**
 * Aplica um objeto de save (já decodificado) ao GameState/CraftingEngine
 * atuais. Ignora silenciosamente qualquer id de item/receita/estação que não
 * exista mais nos dados carregados (o jogo pode ter evoluído desde o save).
 */
export function applyState(save, data, state, engine) {
  state.inventory = new Map((save.inventory || []).filter(([id]) => data.getItem(id)));

  state.stationsBuilt = new Map((save.stationsBuilt || []).filter(([id]) => data.getStation(id)));
  if (!state.stationsBuilt.has("hand")) state.stationsBuilt.set("hand", 1);

  state.toolInstances = new Map(
    Object.entries(save.toolInstances || {}).filter(([id]) => data.getItem(id))
  );

  state.consumableInstances = new Map(
    Object.entries(save.consumableInstances || {}).filter(([id]) => data.getItem(id))
  );

  const now = Date.now();
  state.activeBoosts = Array.isArray(save.activeBoosts)
    ? save.activeBoosts.filter((b) => b && typeof b.expiresAt === "number" && b.expiresAt > now)
    : [];

  state.discoveredRecipes = new Set((save.discoveredRecipes || []).filter((id) => data.getRecipe(id)));
  state.favoriteRecipes = new Set((save.favoriteRecipes || []).filter((id) => data.getRecipe(id)));

  state.log = Array.isArray(save.log) ? save.log : [];

  engine.jobs = (save.jobs || [])
    .filter((j) => data.getRecipe(j.recipeId) && data.getStation(j.station))
    .map((j) => ({
      id: engine.generateJobId(),
      recipeId: j.recipeId,
      station: j.station,
      totalTimeMs: j.totalTimeMs,
      elapsedMs: j.elapsedMs,
      status: j.status === "active" ? "active" : "pending",
      done: false,
      exempt: !!j.exempt,
    }));

  engine.pendingAutomationSteps = Array.isArray(save.pendingAutomationSteps)
    ? save.pendingAutomationSteps
        .filter((s) => s && data.getRecipe(s.recipeId) && s.remainingCount > 0)
        .map((s) => ({
          recipeId: s.recipeId,
          remainingCount: s.remainingCount,
          exempt: s.exempt ?? true,
          timeMultiplier: s.timeMultiplier ?? 1,
        }))
    : [];
}

export function saveToLocalStorage(state, engine) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(captureState(state, engine)));
  } catch (err) {
    console.error("Falha ao salvar no localStorage:", err);
  }
}

export function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.error("Falha ao ler save do localStorage:", err);
    return null;
  }
}

/** Tamanho em bytes do save autosalvo atualmente no localStorage (0 se não houver nenhum). */
export function getSavedSizeBytes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? new TextEncoder().encode(raw).length : 0;
  } catch {
    return 0;
  }
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const binary = atob(b64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function toBase64(state, engine) {
  return utf8ToBase64(JSON.stringify(captureState(state, engine)));
}

export function toJsonString(state, engine) {
  return JSON.stringify(captureState(state, engine), null, 2);
}

/** Aceita tanto um JSON puro colado quanto uma string base64; lança erro com mensagem amigável se falhar. */
export function parseSaveText(text) {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Cole o texto do save antes de carregar.");

  let jsonText = trimmed;
  if (trimmed[0] !== "{" && trimmed[0] !== "[") {
    try {
      jsonText = base64ToUtf8(trimmed);
    } catch {
      throw new Error("Não foi possível decodificar o texto como base64.");
    }
  }

  try {
    return JSON.parse(jsonText);
  } catch {
    throw new Error("O texto colado não é um save válido (JSON inválido).");
  }
}

export function downloadSaveFile(state, engine) {
  const blob = new Blob([toJsonString(state, engine)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  a.href = url;
  a.download = `caminho-do-artesao-save-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
