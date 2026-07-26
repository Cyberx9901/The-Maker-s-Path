#!/usr/bin/env node
/**
 * Gerador de dados do jogo.
 *
 * Este script NÃO faz parte do runtime do jogo. Ele é a ferramenta de autoria
 * usada para produzir /data/items.json, /data/recipes.json e /data/stations.json
 * de forma consistente, evitando repetição manual ao criar cadeias paralelas
 * (madeiras, minérios, tecidos, colheitas, etc).
 *
 * Para adicionar mais conteúdo no futuro, edite este arquivo (ou crie um novo
 * gerador/edite os JSON à mão) e rode `node tools/generate_data.mjs`.
 * O motor do jogo (js/core/*) nunca precisa mudar: ele só lê os JSON.
 */

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");

const items = [];
const recipes = [];
const stations = [];

/**
 * IDs de receita estáveis: derivados do nome (não da ordem de inserção no
 * arquivo). Isso é importante porque o save do jogador guarda `recipeId`
 * direto (jobs na fila, plano do Módulo de Automação) — com um contador
 * global sequencial, inserir conteúdo novo no meio do arquivo reatribuía o
 * ID de TODAS as receitas seguintes, corrompendo silenciosamente saves
 * antigos (a receita do job passava a apontar pra outra coisa, ou sumia).
 * Com o slug do nome, o ID de uma receita só muda se o nome dela mudar.
 */
const usedRecipeIds = new Set();
function slugify(str) {
  return str
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // remove acentos (á -> a, ç -> c, etc)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}
function nextRecipeId(prefix, name) {
  const base = `${prefix}_${slugify(name)}`;
  let id = base;
  let n = 2;
  while (usedRecipeIds.has(id)) {
    id = `${base}_${n}`;
    n += 1;
  }
  usedRecipeIds.add(id);
  return id;
}

function addItem(item) {
  if (items.find((i) => i.id === item.id)) {
    throw new Error(`Item duplicado: ${item.id}`);
  }
  items.push({
    id: item.id,
    name: item.name,
    description: item.description || "",
    category: item.category,
    subcategory: item.subcategory || null,
    weight: item.weight ?? 1,
    value: item.value ?? 1,
    stackSize: item.stackSize ?? 99,
    tags: item.tags || [],
    tool: item.tool || null, // { maxDurability, tier }
    consumable: item.consumable || null, // { charges, effect, ...parâmetros do efeito }
  });
  return item.id;
}

const TIME_SCALE = 5; // multiplicador global de tempo de produção

function addRecipe(r) {
  const id = r.id || nextRecipeId(r.category || "recipe", r.name);
  if (r.id) usedRecipeIds.add(r.id);
  recipes.push({
    id,
    name: r.name,
    description: r.description || "",
    category: r.category || "geral",
    station: r.station, // station id, or "hand" for no station needed
    tools: r.tools || [], // array of tool item ids required (consumes durability)
    toolDurabilityCost: r.toolDurabilityCost ?? 1,
    inputs: r.inputs || [], // [{item, qty}]
    outputs: r.outputs || [], // [{item, qty}]
    time: (r.time ?? 5) * TIME_SCALE, // seconds
    fuel: r.fuel || [], // [{item, qty}]
    energy: r.energy ?? 0,
    tier: r.tier ?? 1,
  });
  return id;
}

function addStation(s) {
  stations.push({
    id: s.id,
    name: s.name,
    description: s.description || "",
    tier: s.tier ?? 1,
    parallelSlots: s.parallelSlots ?? 1,
    buildRecipe: s.buildRecipe || null,
  });
}

// ---------------------------------------------------------------------------
// ESTAÇÕES (algumas são construídas depois; "hand" é sempre disponível)
// ---------------------------------------------------------------------------
addStation({ id: "hand", name: "Mãos / Coleta", description: "Nenhuma estação necessária: coleta e tarefas simples feitas à mão.", tier: 0, parallelSlots: 3 });
addStation({ id: "campfire", name: "Fogueira", description: "Fogo simples para cozinhar e queimar madeira.", tier: 1, parallelSlots: 1 });
addStation({ id: "workbench", name: "Bancada de Trabalho", description: "Estação básica para talhar madeira e montar ferramentas simples.", tier: 1, parallelSlots: 2 });
addStation({ id: "sawmill", name: "Serraria", description: "Corta troncos em tábuas de forma eficiente.", tier: 2, parallelSlots: 1 });
addStation({ id: "charcoal_kiln", name: "Forno de Carvão", description: "Carboniza madeira lentamente para produzir carvão vegetal.", tier: 2, parallelSlots: 1 });
addStation({ id: "stonecutter", name: "Cortador de Pedra", description: "Talha pedra bruta em blocos e tijolos.", tier: 1, parallelSlots: 1 });
addStation({ id: "furnace", name: "Forno de Fundição", description: "Funde minérios em metal líquido.", tier: 2, parallelSlots: 1 });
addStation({ id: "blast_furnace", name: "Alto-Forno", description: "Forno de alta temperatura para ligas avançadas como o aço.", tier: 4, parallelSlots: 1 });
addStation({ id: "forge", name: "Forja", description: "Trabalha metal quente em peças e ferramentas.", tier: 3, parallelSlots: 1 });
addStation({ id: "anvil_station", name: "Bigorna", description: "Martela e molda metal resfriado em componentes precisos.", tier: 3, parallelSlots: 1 });
addStation({ id: "windmill", name: "Moinho de Vento", description: "Mói grãos em farinha.", tier: 2, parallelSlots: 1 });
addStation({ id: "oven", name: "Forno de Padaria", description: "Assa massas e pães.", tier: 2, parallelSlots: 2 });
addStation({ id: "kitchen_counter", name: "Bancada de Cozinha", description: "Prepara e combina ingredientes.", tier: 1, parallelSlots: 2 });
addStation({ id: "loom", name: "Tear", description: "Tece fibras em tecido.", tier: 2, parallelSlots: 1 });
addStation({ id: "tannery", name: "Curtume", description: "Transforma peles em couro curtido.", tier: 2, parallelSlots: 1 });
addStation({ id: "press", name: "Prensa", description: "Prensa sementes, cana e uvas para extrair óleo, açúcar e suco.", tier: 2, parallelSlots: 1 });
addStation({ id: "chemistry_lab", name: "Laboratório Químico", description: "Reações químicas controladas para materiais avançados.", tier: 4, parallelSlots: 1 });
addStation({ id: "refinery", name: "Refinaria", description: "Refina óleo cru em produtos derivados.", tier: 4, parallelSlots: 1 });
addStation({ id: "assembler", name: "Montadora", description: "Monta componentes em máquinas complexas.", tier: 5, parallelSlots: 1 });
addStation({ id: "factory", name: "Fábrica", description: "Produção industrial em larga escala, o topo da cadeia produtiva.", tier: 6, parallelSlots: 3 });
addStation({ id: "farm_plot", name: "Canteiro de Cultivo", description: "Terra preparada para plantio de culturas.", tier: 1, parallelSlots: 4 });
addStation({ id: "pasture", name: "Pasto", description: "Área para criação de animais.", tier: 1, parallelSlots: 4 });
addStation({ id: "well", name: "Poço", description: "Fonte de água limpa.", tier: 1, parallelSlots: 1 });
addStation({ id: "advanced_foundry", name: "Fundição Avançada", description: "Forno de altíssima temperatura para metais leves e refratários como titânio e alumínio.", tier: 7, parallelSlots: 1 });
addStation({ id: "electronics_workshop", name: "Oficina de Eletrônica", description: "Bancada limpa e precisa para montar componentes eletrônicos.", tier: 7, parallelSlots: 1 });
addStation({ id: "reactor", name: "Reator", description: "Instalação para enriquecer urânio e gerar energia em escala industrial.", tier: 9, parallelSlots: 1 });
addStation({ id: "automation_lab", name: "Laboratório de Automação", description: "Monta e programa braços robóticos e drones.", tier: 8, parallelSlots: 1 });
addStation({ id: "launch_pad", name: "Plataforma de Lançamento", description: "Estrutura para montar e lançar foguetes e satélites — o ápice da engenharia do artesão.", tier: 9, parallelSlots: 1 });

// ---------------------------------------------------------------------------
// Helpers genéricos de coleta (gather) — sem estação, sem insumo, tempo curto
// ---------------------------------------------------------------------------
function addGather({ item, name, time = 3, station = "hand", tools = [], qty = 1, category = "coleta" }) {
  addRecipe({
    name: `Coletar ${name}`,
    description: `Coleta manual de ${name}.`,
    category,
    station,
    tools,
    inputs: [],
    outputs: [{ item, qty }],
    time,
    tier: 1,
  });
}

// ---------------------------------------------------------------------------
// 1. MADEIRA — três tipos, mesma cadeia: tora -> tábua / lenha / carvão vegetal
// ---------------------------------------------------------------------------
const woodTypes = [
  { id: "oak", name: "Carvalho" },
  { id: "pine", name: "Pinho" },
  { id: "birch", name: "Bétula" },
  { id: "mahogany", name: "Mogno" },
  { id: "ebony", name: "Ébano" },
];

for (const w of woodTypes) {
  const log = addItem({
    id: `${w.id}_log`,
    name: `Tora de ${w.name}`,
    description: `Tronco recém-cortado de ${w.name}.`,
    category: "raw_material",
    subcategory: "wood",
    weight: 5,
    value: 2,
    tags: ["wood", "raw"],
  });
  addGather({ item: log, name: `Tora de ${w.name}`, time: 4 });

  const plank = addItem({
    id: `${w.id}_plank`,
    name: `Tábua de ${w.name}`,
    description: `Madeira serrada de ${w.name}, pronta para construção e marcenaria.`,
    category: "material",
    subcategory: "wood",
    weight: 2,
    value: 4,
    tags: ["wood", "processed"],
  });
  addRecipe({
    name: `Serrar Tábua de ${w.name}`,
    description: `Corta uma tora de ${w.name} em tábuas na serraria.`,
    category: "madeira",
    station: "sawmill",
    inputs: [{ item: log, qty: 1 }],
    outputs: [{ item: plank, qty: 4 }],
    time: 6,
    tier: 1,
  });
  // também dá pra fazer à mão, mais devagar e com menos rendimento
  addRecipe({
    name: `Talhar Tábua de ${w.name} à Mão`,
    description: `Talha uma tora de ${w.name} manualmente, sem precisar de estação.`,
    category: "madeira",
    station: "hand",
    inputs: [{ item: log, qty: 1 }],
    outputs: [{ item: plank, qty: 2 }],
    time: 10,
    tier: 1,
  });

  const firewood = addItem({
    id: `${w.id}_firewood`,
    name: `Lenha de ${w.name}`,
    description: `Pedaços de ${w.name} prontos para queimar.`,
    category: "fuel",
    subcategory: "wood_fuel",
    weight: 1,
    value: 1,
    tags: ["fuel", "wood"],
  });
  addRecipe({
    name: `Rachar Lenha de ${w.name}`,
    description: `Racha uma tora de ${w.name} em lenha.`,
    category: "madeira",
    station: "hand",
    inputs: [{ item: log, qty: 1 }],
    outputs: [{ item: firewood, qty: 3 }],
    time: 4,
    tier: 1,
  });

  const charcoal = addItem({
    id: `${w.id}_charcoal`,
    name: `Carvão Vegetal de ${w.name}`,
    description: `Carvão produzido pela carbonização lenta da madeira de ${w.name}. Ótimo combustível e redutor metalúrgico.`,
    category: "fuel",
    subcategory: "charcoal",
    weight: 1,
    value: 5,
    tags: ["fuel", "metallurgy", "charcoal"],
  });
  addRecipe({
    name: `Carbonizar ${w.name}`,
    description: `Queima lentamente lenha de ${w.name} sem oxigênio suficiente para virar carvão vegetal.`,
    category: "madeira",
    station: "charcoal_kiln",
    inputs: [{ item: firewood, qty: 4 }],
    outputs: [{ item: charcoal, qty: 2 }],
    time: 30,
    tier: 2,
  });
}

// tábua/lenha/carvão genéricos (aceitos em receitas que não ligam para o tipo de madeira)
const genericPlank = addItem({ id: "plank", name: "Tábua", description: "Tábua de madeira genérica, obtida processando qualquer tábua específica.", category: "material", subcategory: "wood", weight: 2, value: 3, tags: ["wood", "processed"] });
for (const w of woodTypes) {
  addRecipe({
    name: `Padronizar Tábua de ${w.name}`,
    description: "Converte tábuas de um tipo específico de madeira em tábua genérica para uso em receitas gerais.",
    category: "madeira",
    station: "hand",
    inputs: [{ item: `${w.id}_plank`, qty: 1 }],
    outputs: [{ item: genericPlank, qty: 1 }],
    time: 2,
    tier: 1,
  });
}

const woodPulp = addItem({ id: "wood_pulp", name: "Polpa de Madeira", description: "Madeira triturada e misturada com água, matéria-prima do papel.", category: "material", subcategory: "wood", weight: 1, value: 3, tags: ["wood"] });
addRecipe({
  name: "Triturar Polpa de Madeira",
  description: "Tritura tábuas com água para formar polpa de madeira.",
  category: "madeira",
  station: "workbench",
  inputs: [{ item: genericPlank, qty: 2 }, { item: "water", qty: 1 }],
  outputs: [{ item: woodPulp, qty: 2 }],
  time: 6,
  tier: 2,
});

const paper = addItem({ id: "paper", name: "Papel", description: "Folha fina obtida a partir da polpa de madeira prensada e seca.", category: "material", subcategory: "paper", weight: 0.1, value: 6, tags: ["paper"] });
addRecipe({
  name: "Prensar Papel",
  description: "Prensa e seca a polpa de madeira formando folhas de papel.",
  category: "madeira",
  station: "press",
  inputs: [{ item: woodPulp, qty: 1 }],
  outputs: [{ item: paper, qty: 3 }],
  time: 8,
  tier: 2,
});
const book = addItem({ id: "book", name: "Livro", description: "Folhas de papel encadernadas em couro e coladas, registro duradouro de conhecimento.", category: "material", subcategory: "paper", weight: 0.5, value: 25, tags: ["paper", "rare"] });
addRecipe({ name: "Encadernar Livro", category: "madeira", station: "workbench", inputs: [{ item: paper, qty: 5 }, { item: "leather", qty: 1 }, { item: "animal_glue", qty: 1 }], outputs: [{ item: book, qty: 1 }], time: 15, tier: 3 });

const toolHandle = addItem({ id: "tool_handle", name: "Cabo de Ferramenta", description: "Cabo de madeira talhado, base para montar ferramentas manuais.", category: "component", subcategory: "wood", weight: 1, value: 3, tags: ["wood", "component"] });
addRecipe({
  name: "Talhar Cabo de Ferramenta",
  description: "Talha uma tábua em formato de cabo para ferramentas.",
  category: "madeira",
  station: "workbench",
  inputs: [{ item: genericPlank, qty: 1 }],
  outputs: [{ item: toolHandle, qty: 2 }],
  time: 5,
  tier: 1,
});

const woodenFurniture = [
  { id: "wooden_table", name: "Mesa de Madeira", qtyPlank: 6, time: 15 },
  { id: "wooden_chair", name: "Cadeira de Madeira", qtyPlank: 3, time: 10 },
  { id: "wooden_cabinet", name: "Armário de Madeira", qtyPlank: 8, time: 20 },
  { id: "storage_chest", name: "Baú de Armazenamento", qtyPlank: 5, time: 12 },
];
for (const f of woodenFurniture) {
  const id = addItem({ id: f.id, name: f.name, description: `${f.name} construída em madeira na bancada de trabalho.`, category: "furniture", subcategory: "wood", weight: 15, value: 20, tags: ["furniture", "wood"] });
  addRecipe({
    name: `Montar ${f.name}`,
    category: "madeira",
    station: "workbench",
    tools: ["hammer"],
    inputs: [{ item: genericPlank, qty: f.qtyPlank }, { item: "nail", qty: 4 }],
    outputs: [{ item: id, qty: 1 }],
    time: f.time,
    tier: 2,
  });
}

const bookshelf = addItem({ id: "bookshelf", name: "Estante de Livros", description: "Estante de madeira que guarda livros encadernados, símbolo do conhecimento acumulado do artesão.", category: "furniture", subcategory: "wood", weight: 18, value: 45, tags: ["furniture", "wood"] });
addRecipe({ name: "Montar Estante de Livros", category: "madeira", station: "workbench", tools: ["hammer"], inputs: [{ item: genericPlank, qty: 4 }, { item: book, qty: 5 }, { item: "nail", qty: 4 }], outputs: [{ item: bookshelf, qty: 1 }], time: 18, tier: 3 });

const woodWallItem = addItem({ id: "wooden_wall", name: "Parede de Madeira", description: "Painel de madeira para construção de estruturas.", category: "building_part", subcategory: "wood", weight: 10, value: 10, tags: ["building", "wood"] });
addRecipe({ name: "Construir Parede de Madeira", category: "construcao", station: "workbench", tools: ["hammer"], inputs: [{ item: genericPlank, qty: 6 }, { item: "nail", qty: 6 }], outputs: [{ item: woodWallItem, qty: 1 }], time: 12, tier: 2 });
const woodFloorItem = addItem({ id: "wooden_floor", name: "Piso de Madeira", description: "Painel de piso de madeira.", category: "building_part", subcategory: "wood", weight: 10, value: 10, tags: ["building", "wood"] });
addRecipe({ name: "Construir Piso de Madeira", category: "construcao", station: "workbench", tools: ["hammer"], inputs: [{ item: genericPlank, qty: 6 }, { item: "nail", qty: 4 }], outputs: [{ item: woodFloorItem, qty: 1 }], time: 12, tier: 2 });
const woodRoofItem = addItem({ id: "wooden_roof", name: "Telhado de Madeira", description: "Estrutura de telhado em madeira.", category: "building_part", subcategory: "wood", weight: 12, value: 12, tags: ["building", "wood"] });
addRecipe({ name: "Construir Telhado de Madeira", category: "construcao", station: "workbench", tools: ["hammer"], inputs: [{ item: genericPlank, qty: 8 }, { item: "nail", qty: 6 }], outputs: [{ item: woodRoofItem, qty: 1 }], time: 15, tier: 2 });

const smallHouse = addItem({ id: "small_house", name: "Casa Pequena", description: "Uma construção completa montada a partir de paredes, piso e telhado.", category: "building", subcategory: "structure", weight: 200, value: 300, tags: ["building", "endgame"] });
addRecipe({
  name: "Construir Casa Pequena",
  category: "construcao",
  station: "workbench",
  tools: ["hammer"],
  inputs: [{ item: woodWallItem, qty: 4 }, { item: woodFloorItem, qty: 2 }, { item: woodRoofItem, qty: 2 }],
  outputs: [{ item: smallHouse, qty: 1 }],
  time: 40,
  tier: 3,
});

// resina e alcatrão (subprodutos de madeira usados em química/lubrificação)
const treeSap = addItem({ id: "tree_sap", name: "Seiva de Árvore", description: "Seiva pegajosa extraída de troncos vivos.", category: "raw_material", subcategory: "wood", weight: 1, value: 4, tags: ["wood", "raw"] });
addGather({ item: treeSap, name: "Seiva de Árvore", time: 5 });
const resin = addItem({ id: "resin", name: "Resina", description: "Seiva endurecida e purificada, usada em vernizes e colas.", category: "material", subcategory: "wood", weight: 1, value: 6, tags: ["wood"] });
addRecipe({ name: "Purificar Resina", category: "madeira", station: "campfire", inputs: [{ item: treeSap, qty: 2 }], outputs: [{ item: resin, qty: 1 }], time: 10, tier: 2 });
const tar = addItem({ id: "tar", name: "Alcatrão", description: "Substância viscosa obtida da destilação seca de madeira, usada como lubrificante e impermeabilizante.", category: "material", subcategory: "wood", weight: 1, value: 7, tags: ["wood", "fuel"] });
addRecipe({ name: "Destilar Alcatrão", category: "madeira", station: "charcoal_kiln", inputs: [{ item: genericPlank, qty: 3 }], outputs: [{ item: tar, qty: 1 }, { item: "charcoal", qty: 1 }], time: 20, tier: 2 });

// ---------------------------------------------------------------------------
// carvão vegetal genérico (aceito em receitas de metalurgia)
// ---------------------------------------------------------------------------
const charcoalGeneric = addItem({ id: "charcoal", name: "Carvão Vegetal", description: "Carvão vegetal genérico, obtido de qualquer tipo de madeira carbonizada.", category: "fuel", subcategory: "charcoal", weight: 1, value: 5, tags: ["fuel", "metallurgy"] });
for (const w of woodTypes) {
  addRecipe({
    name: `Padronizar Carvão de ${w.name}`,
    category: "madeira",
    station: "hand",
    inputs: [{ item: `${w.id}_charcoal`, qty: 1 }],
    outputs: [{ item: charcoalGeneric, qty: 1 }],
    time: 1,
    tier: 1,
  });
}

// ---------------------------------------------------------------------------
// 2. PEDRA, MINERAIS E COMBUSTÍVEIS FÓSSEIS
// ---------------------------------------------------------------------------
const stone = addItem({ id: "stone", name: "Pedra Bruta", description: "Pedra recolhida diretamente de afloramentos rochosos.", category: "raw_material", subcategory: "stone", weight: 4, value: 1, tags: ["stone", "raw"] });
addGather({ item: stone, name: "Pedra Bruta", time: 3 });

const cobblestone = addItem({ id: "cobblestone", name: "Pedregulho", description: "Pedra quebrada em fragmentos manejáveis.", category: "material", subcategory: "stone", weight: 3, value: 2, tags: ["stone"] });
addRecipe({ name: "Quebrar Pedregulho", category: "pedra", station: "hand", tools: ["stone_hammer"], inputs: [{ item: stone, qty: 1 }], outputs: [{ item: cobblestone, qty: 2 }], time: 4, tier: 1 });

const stoneBrick = addItem({ id: "stone_brick", name: "Tijolo de Pedra", description: "Bloco de pedra talhado com precisão para construção.", category: "material", subcategory: "stone", weight: 4, value: 5, tags: ["stone", "building"] });
addRecipe({ name: "Talhar Tijolo de Pedra", category: "pedra", station: "stonecutter", inputs: [{ item: cobblestone, qty: 2 }], outputs: [{ item: stoneBrick, qty: 1 }], time: 8, tier: 1 });

const gravel = addItem({ id: "gravel", name: "Cascalho", description: "Fragmentos finos de pedra, usados em concreto e filtragem.", category: "material", subcategory: "stone", weight: 2, value: 1, tags: ["stone"] });
addRecipe({ name: "Triturar Cascalho", category: "pedra", station: "stonecutter", inputs: [{ item: cobblestone, qty: 1 }], outputs: [{ item: gravel, qty: 3 }], time: 4, tier: 1 });

const flint = addItem({ id: "flint", name: "Sílex", description: "Pedra afiada usada para acender fogo e como ponta de ferramentas primitivas.", category: "raw_material", subcategory: "stone", weight: 0.5, value: 3, tags: ["stone", "raw"] });
addGather({ item: flint, name: "Sílex", time: 4 });

const clay = addItem({ id: "clay", name: "Argila", description: "Barro maleável coletado às margens de rios.", category: "raw_material", subcategory: "clay", weight: 3, value: 2, tags: ["raw"] });
addGather({ item: clay, name: "Argila", time: 3 });
const brick = addItem({ id: "brick", name: "Tijolo Cozido", description: "Argila endurecida no forno, material de construção resistente.", category: "material", subcategory: "clay", weight: 3, value: 6, tags: ["building"] });
addRecipe({ name: "Assar Tijolo", category: "ceramica", station: "furnace", fuel: [{ item: "charcoal", qty: 1 }], inputs: [{ item: clay, qty: 2 }], outputs: [{ item: brick, qty: 2 }], time: 12, tier: 2 });
const ceramicPot = addItem({ id: "ceramic_pot", name: "Pote de Cerâmica", description: "Recipiente de argila cozida usado para armazenar líquidos e alimentos.", category: "tool", subcategory: "clay", weight: 2, value: 8, tags: ["container"] });
addRecipe({ name: "Moldar Pote de Cerâmica", category: "ceramica", station: "furnace", fuel: [{ item: "charcoal", qty: 1 }], inputs: [{ item: clay, qty: 3 }], outputs: [{ item: ceramicPot, qty: 1 }], time: 15, tier: 2 });

const sand = addItem({ id: "sand", name: "Areia", description: "Grãos finos de sílica coletados em praias e desertos.", category: "raw_material", subcategory: "sand", weight: 2, value: 1, tags: ["raw"] });
addGather({ item: sand, name: "Areia", time: 3 });
const glass = addItem({ id: "glass", name: "Vidro", description: "Areia fundida em alta temperatura, transparente e frágil.", category: "material", subcategory: "glass", weight: 1, value: 8, tags: ["glass"] });
addRecipe({ name: "Fundir Vidro", category: "vidro", station: "furnace", fuel: [{ item: "coal", qty: 1 }], inputs: [{ item: sand, qty: 2 }], outputs: [{ item: glass, qty: 1 }], time: 14, tier: 3 });

const salt = addItem({ id: "salt", name: "Sal", description: "Cristais minerais usados para conservar alimentos e em química.", category: "raw_material", subcategory: "mineral", weight: 1, value: 2, tags: ["raw", "food"] });
addGather({ item: salt, name: "Sal", time: 3 });
const quartz = addItem({ id: "quartz", name: "Quartzo", description: "Cristal mineral translúcido usado em joalheria e instrumentos de precisão.", category: "raw_material", subcategory: "mineral", weight: 1, value: 10, tags: ["raw", "gem"] });
addGather({ item: quartz, name: "Quartzo", time: 6 });
const sulfur = addItem({ id: "sulfur", name: "Enxofre", description: "Mineral amarelo usado em pólvora e química.", category: "raw_material", subcategory: "mineral", weight: 1, value: 6, tags: ["raw", "chemistry"] });
addGather({ item: sulfur, name: "Enxofre", time: 5 });
const saltpeter = addItem({ id: "saltpeter", name: "Salitre", description: "Mineral nitrogenado usado em pólvora e fertilizantes.", category: "raw_material", subcategory: "mineral", weight: 1, value: 6, tags: ["raw", "chemistry"] });
addGather({ item: saltpeter, name: "Salitre", time: 5 });

const coal = addItem({ id: "coal", name: "Carvão Mineral", description: "Combustível fóssil mineral extraído de veios subterrâneos.", category: "fuel", subcategory: "mineral_fuel", weight: 2, value: 4, tags: ["fuel", "mineral", "metallurgy"] });
addGather({ item: coal, name: "Carvão Mineral", time: 6 });

const crudeOil = addItem({ id: "crude_oil", name: "Petróleo Bruto", description: "Líquido fóssil viscoso extraído do subsolo, base da petroquímica.", category: "raw_material", subcategory: "fossil", weight: 3, value: 8, tags: ["raw", "fuel"] });
addGather({ item: crudeOil, name: "Petróleo Bruto", time: 8 });
const refinedOil = addItem({ id: "refined_oil", name: "Óleo Refinado", description: "Petróleo processado em derivados utilizáveis.", category: "material", subcategory: "fossil", weight: 2, value: 14, tags: ["fuel", "chemistry"] });
addRecipe({ name: "Refinar Óleo", category: "quimica", station: "refinery", fuel: [{ item: "coal", qty: 1 }], inputs: [{ item: crudeOil, qty: 2 }], outputs: [{ item: refinedOil, qty: 1 }], time: 20, tier: 4 });
const lampOil = addItem({ id: "lamp_oil", name: "Óleo de Lamparina", description: "Combustível líquido leve para iluminação e máquinas simples.", category: "fuel", subcategory: "oil_fuel", weight: 1, value: 6, tags: ["fuel"] });
addRecipe({ name: "Destilar Óleo de Lamparina", category: "quimica", station: "refinery", inputs: [{ item: refinedOil, qty: 1 }], outputs: [{ item: lampOil, qty: 2 }], time: 10, tier: 4 });
const lubricant = addItem({ id: "lubricant", name: "Lubrificante", description: "Óleo tratado para reduzir atrito em engrenagens e máquinas.", category: "material", subcategory: "fossil", weight: 1, value: 12, tags: ["chemistry", "machine"] });
addRecipe({ name: "Produzir Lubrificante", category: "quimica", station: "refinery", inputs: [{ item: refinedOil, qty: 1 }, { item: tar, qty: 1 }], outputs: [{ item: lubricant, qty: 2 }], time: 15, tier: 4 });
const plastic = addItem({ id: "plastic", name: "Plástico", description: "Polímero sintético moldável, versátil na fabricação de componentes.", category: "material", subcategory: "polymer", weight: 1, value: 15, tags: ["chemistry", "component"] });
addRecipe({ name: "Polimerizar Plástico", category: "quimica", station: "chemistry_lab", inputs: [{ item: refinedOil, qty: 2 }, { item: sulfur, qty: 1 }], outputs: [{ item: plastic, qty: 2 }], time: 18, tier: 5 });

const gunpowder = addItem({ id: "gunpowder", name: "Pólvora", description: "Mistura explosiva de enxofre, salitre e carvão.", category: "material", subcategory: "chemistry", weight: 1, value: 20, tags: ["chemistry", "rare"] });
addRecipe({ name: "Misturar Pólvora", category: "quimica", station: "chemistry_lab", inputs: [{ item: sulfur, qty: 1 }, { item: saltpeter, qty: 2 }, { item: charcoalGeneric, qty: 1 }], outputs: [{ item: gunpowder, qty: 2 }], time: 20, tier: 4 });

const water = addItem({ id: "water", name: "Água", description: "Água limpa, essencial em incontáveis receitas.", category: "raw_material", subcategory: "liquid", weight: 1, value: 0, tags: ["raw", "liquid"] });
addRecipe({ name: "Coletar Água do Poço", category: "coleta", station: "well", inputs: [], outputs: [{ item: water, qty: 5 }], time: 2, tier: 1 });

// ---------------------------------------------------------------------------
// 3. MINÉRIOS E METALURGIA
// ---------------------------------------------------------------------------
const ores = [
  { id: "iron", name: "Ferro", value: 8 },
  { id: "copper", name: "Cobre", value: 7 },
  { id: "tin", name: "Estanho", value: 9 },
  { id: "gold", name: "Ouro", value: 20 },
  { id: "silver", name: "Prata", value: 16 },
  { id: "aluminum", name: "Alumínio", value: 12 },
  { id: "titanium", name: "Titânio", value: 28 },
  { id: "nickel", name: "Níquel", value: 14 },
  { id: "platinum", name: "Platina", value: 40 },
  { id: "lithium", name: "Lítio", value: 18 },
];

for (const ore of ores) {
  const oreItem = addItem({
    id: `${ore.id}_ore`,
    name: `Minério de ${ore.name}`,
    description: `Rocha rica em ${ore.name}, extraída de veios minerais.`,
    category: "raw_material",
    subcategory: "ore",
    weight: 5,
    value: ore.value,
    tags: ["ore", "raw", "metal"],
  });
  addGather({ item: oreItem, name: `Minério de ${ore.name}`, time: 7 });

  const crushed = addItem({
    id: `crushed_${ore.id}_ore`,
    name: `Minério de ${ore.name} Triturado`,
    description: `Minério de ${ore.name} britado, com maior superfície para fundição eficiente.`,
    category: "material",
    subcategory: "ore",
    weight: 3,
    value: ore.value + 2,
    tags: ["ore", "metal"],
  });
  addRecipe({
    name: `Britar Minério de ${ore.name}`,
    category: "metalurgia",
    station: "stonecutter",
    inputs: [{ item: oreItem, qty: 1 }],
    outputs: [{ item: crushed, qty: 2 }],
    time: 6,
    tier: 2,
  });

  const molten = addItem({
    id: `molten_${ore.id}`,
    name: `${ore.name} Líquido`,
    description: `${ore.name} fundido em altíssima temperatura, ainda incandescente.`,
    category: "material",
    subcategory: "molten_metal",
    weight: 4,
    value: ore.value + 6,
    tags: ["metal", "molten"],
  });
  addRecipe({
    name: `Fundir ${ore.name}`,
    description: `Funde minério de ${ore.name} triturado no forno com carvão em alta temperatura.`,
    category: "metalurgia",
    station: "furnace",
    fuel: [{ item: "charcoal", qty: 2 }],
    inputs: [{ item: crushed, qty: 2 }],
    outputs: [{ item: molten, qty: 1 }],
    time: 20,
    tier: 3,
    energy: 800, // temperatura necessária (unidade arbitrária, ilustra o requisito de temperatura)
  });

  const ingot = addItem({
    id: `${ore.id}_ingot`,
    name: `Lingote de ${ore.name}`,
    description: `${ore.name} resfriado e solidificado em barra, pronto para forjar.`,
    category: "material",
    subcategory: "ingot",
    weight: 3,
    value: ore.value + 10,
    tags: ["metal", "ingot"],
  });
  addRecipe({
    name: `Moldar Lingote de ${ore.name}`,
    category: "metalurgia",
    station: "furnace",
    inputs: [{ item: molten, qty: 1 }],
    outputs: [{ item: ingot, qty: 1 }],
    time: 8,
    tier: 3,
  });
}

const bronzeIngot = addItem({ id: "bronze_ingot", name: "Lingote de Bronze", description: "Liga de cobre e estanho, mais resistente que os metais puros.", category: "material", subcategory: "ingot", weight: 3, value: 22, tags: ["metal", "alloy", "ingot"] });
addRecipe({
  name: "Ligar Bronze",
  category: "metalurgia",
  station: "forge",
  fuel: [{ item: "charcoal", qty: 1 }],
  inputs: [{ item: "copper_ingot", qty: 2 }, { item: "tin_ingot", qty: 1 }],
  outputs: [{ item: bronzeIngot, qty: 2 }],
  time: 15,
  tier: 3,
});

const steelIngot = addItem({ id: "steel_ingot", name: "Lingote de Aço", description: "Liga de ferro e carvão temperada no alto-forno, extremamente resistente.", category: "material", subcategory: "ingot", weight: 3, value: 35, tags: ["metal", "alloy", "ingot"] });
addRecipe({
  name: "Fundir Aço",
  category: "metalurgia",
  station: "blast_furnace",
  fuel: [{ item: "coal", qty: 2 }],
  inputs: [{ item: "iron_ingot", qty: 2 }, { item: charcoalGeneric, qty: 1 }],
  outputs: [{ item: steelIngot, qty: 1 }],
  time: 30,
  tier: 4,
  energy: 1500,
});

const metalPlate = addItem({ id: "metal_plate", name: "Chapa de Metal", description: "Lingote de metal martelado e achatado em uma chapa fina.", category: "component", subcategory: "metal", weight: 2, value: 14, tags: ["metal", "component"] });
addRecipe({ name: "Martelar Chapa de Ferro", category: "metalurgia", station: "anvil_station", tools: ["hammer"], inputs: [{ item: "iron_ingot", qty: 1 }], outputs: [{ item: metalPlate, qty: 2 }], time: 10, tier: 3 });
const metalGear = addItem({ id: "metal_gear", name: "Engrenagem", description: "Engrenagem metálica de precisão, peça-chave de qualquer máquina.", category: "component", subcategory: "metal", weight: 1, value: 18, tags: ["metal", "component", "machine"] });
addRecipe({ name: "Usinar Engrenagem", category: "metalurgia", station: "anvil_station", tools: ["hammer"], inputs: [{ item: "steel_ingot", qty: 1 }], outputs: [{ item: metalGear, qty: 2 }], time: 14, tier: 4 });
const nail = addItem({ id: "nail", name: "Prego", description: "Pequena haste de metal pontiaguda, essencial para carpintaria.", category: "component", subcategory: "metal", weight: 0.1, value: 1, tags: ["metal", "component"] });
addRecipe({ name: "Forjar Pregos", category: "metalurgia", station: "forge", inputs: [{ item: "iron_ingot", qty: 1 }], outputs: [{ item: nail, qty: 20 }], time: 8, tier: 3 });
const wire = addItem({ id: "wire", name: "Fio de Metal", description: "Fio fino de metal, usado em componentes elétricos e mecânicos.", category: "component", subcategory: "metal", weight: 0.2, value: 5, tags: ["metal", "component"] });
addRecipe({ name: "Estirar Fio de Cobre", category: "metalurgia", station: "anvil_station", inputs: [{ item: "copper_ingot", qty: 1 }], outputs: [{ item: wire, qty: 6 }], time: 8, tier: 3 });

// ---------------------------------------------------------------------------
// 4. FERRAMENTAS (progressão pedra -> ferro -> aço)
// ---------------------------------------------------------------------------
// primeira ferramenta: martelo de pedra, feito só com pedra + cabo, sem ferramentas prévias
const stoneHammer = addItem({ id: "stone_hammer", name: "Martelo de Pedra", description: "Ferramenta primitiva usada para quebrar pedra e montar outras ferramentas.", category: "tool", subcategory: "hand_tool", weight: 3, value: 10, tags: ["tool"], tool: { maxDurability: 40, tier: 1 } });
addRecipe({ name: "Amarrar Martelo de Pedra", category: "ferramentas", station: "hand", inputs: [{ item: stone, qty: 2 }, { item: toolHandle, qty: 1 }], outputs: [{ item: stoneHammer, qty: 1 }], time: 8, tier: 1 });

const toolTiers = [
  { tier: "stone", tierName: "Pedra", material: "stone", matQty: 3, prevTool: "stone_hammer", durability: 50, tierNum: 1, station: "workbench" },
  { tier: "iron", tierName: "Ferro", material: "iron_ingot", matQty: 2, prevTool: "hammer", durability: 120, tierNum: 3, station: "forge" },
  { tier: "steel", tierName: "Aço", material: "steel_ingot", matQty: 2, prevTool: "hammer", durability: 250, tierNum: 4, station: "forge" },
];
const toolKinds = [
  { id: "axe", name: "Machado", desc: "corta madeira" },
  { id: "pickaxe", name: "Picareta", desc: "minera pedra e minérios" },
  { id: "hoe", name: "Enxada", desc: "prepara a terra para plantio" },
  { id: "sword", name: "Espada", desc: "arma corpo a corpo" },
];

for (const t of toolTiers) {
  for (const k of toolKinds) {
    if (t.tier === "stone" && k.id === "sword") continue; // sem espada de pedra, só a partir do ferro
    const id = `${t.tier}_${k.id}`;
    const itemId = addItem({
      id,
      name: `${k.name} de ${t.tierName}`,
      description: `${k.name} feito de ${t.tierName.toLowerCase()}, ${k.desc}.`,
      category: "tool",
      subcategory: "hand_tool",
      weight: 3,
      value: 15 * t.tierNum,
      tags: ["tool", k.id],
      tool: { maxDurability: t.durability, tier: t.tierNum },
    });
    addRecipe({
      name: `Fabricar ${k.name} de ${t.tierName}`,
      category: "ferramentas",
      station: t.station,
      tools: t.tier === "stone" ? ["stone_hammer"] : ["hammer"],
      inputs: [{ item: t.material, qty: t.matQty }, { item: toolHandle, qty: 1 }],
      outputs: [{ item: itemId, qty: 1 }],
      time: 10 + t.tierNum * 4,
      tier: t.tierNum,
    });
  }
}

// martelo "genérico" de metal (necessário para forjar tudo a partir do ferro)
const hammer = addItem({ id: "hammer", name: "Martelo", description: "Martelo de ferreiro, ferramenta essencial em forjas e bigornas.", category: "tool", subcategory: "hand_tool", weight: 4, value: 25, tags: ["tool"], tool: { maxDurability: 150, tier: 2 } });
addRecipe({ name: "Forjar Martelo", category: "ferramentas", station: "forge", tools: ["stone_hammer"], inputs: [{ item: "iron_ingot", qty: 2 }, { item: toolHandle, qty: 1 }], outputs: [{ item: hammer, qty: 1 }], time: 15, tier: 2 });

const stonePickaxe = "stone_pickaxe"; // referenciado antes de ser criado no loop acima; garantimos existência
const ironPickaxe = "iron_pickaxe";
const steelPickaxe = "steel_pickaxe";
const stoneAxe = "stone_axe";
const ironAxe = "iron_axe";
const steelAxe = "steel_axe";

// versão barata e bem inicial do Módulo de Automação (ver seção 13): amarrada
// só com tábua, pedra e seiva, dá pra montar nos primeiros minutos de jogo.
// Em troca de ser tão acessível, só resolve até 2 níveis de insumo faltante
// (o módulo completo, de tier 8, resolve a cadeia inteira sem limite).
const basicAutomationKit = addItem({
  id: "basic_automation_kit",
  name: "Kit de Automação Improvisado",
  description: "Versão rudimentar do Módulo de Automação, amarrada com tábua, pedra e seiva. Só consegue resolver até 2 níveis de insumo em falta antes de se perder, mas já pode ser montado nos primeiros minutos de jogo.",
  category: "consumable",
  subcategory: "automation",
  weight: 1,
  value: 20,
  tags: ["consumable", "automation"],
  consumable: { charges: 1, effect: "batch_craft", batchSize: 5, maxDepth: 2 },
});
addRecipe({
  name: "Amarrar Kit de Automação Improvisado",
  description: "Monta um automatizador rudimentar com materiais básicos, sem precisar de nenhuma estação.",
  category: "automacao",
  station: "hand",
  inputs: [{ item: "plank", qty: 2 }, { item: stone, qty: 2 }, { item: treeSap, qty: 1 }],
  outputs: [{ item: basicAutomationKit, qty: 1 }],
  time: 12,
  tier: 1,
});

// item simples que agenda coletas automáticas (categoria "coleta") sem
// precisar clicar em "Coletar" toda vez. Em troca de não exigir atenção do
// jogador, cada coleta agendada demora 50x mais que fazer à mão.
const simpleAutoGatherer = addItem({
  id: "simple_auto_gatherer",
  name: "Coletor Automático Simples",
  description: "Armadilha simples de madeira e pedra que faz a coleta de recursos sozinha, sem precisar de atenção — mas cada coleta demora 50x mais que fazer à mão.",
  category: "consumable",
  subcategory: "automation",
  weight: 2,
  value: 25,
  tags: ["consumable", "automation"],
  consumable: { charges: 1, effect: "auto_gather", batchSize: 20, timeMultiplier: 50 },
});
addRecipe({
  name: "Montar Coletor Automático Simples",
  description: "Monta uma armadilha de coleta simples com tábua e pedra, sem precisar de nenhuma estação.",
  category: "automacao",
  station: "hand",
  inputs: [{ item: "plank", qty: 3 }, { item: stone, qty: 2 }],
  outputs: [{ item: simpleAutoGatherer, qty: 1 }],
  time: 15,
  tier: 1,
});

// ---------------------------------------------------------------------------
// 5. AGRICULTURA — colheitas com ciclo plantar -> colher -> processar
// ---------------------------------------------------------------------------
const crops = [
  { id: "wheat", name: "Trigo", grainName: "Grão de Trigo" },
  { id: "corn", name: "Milho", grainName: "Espiga de Milho" },
  { id: "cotton", name: "Algodão", grainName: "Fibra de Algodão", isFiber: true },
  { id: "flax", name: "Linho", grainName: "Fibra de Linho", isFiber: true },
  { id: "sugarcane", name: "Cana-de-Açúcar", grainName: "Cana Colhida", isSugar: true },
  { id: "grape", name: "Uva", grainName: "Cacho de Uva", isFruit: true },
  { id: "coffee", name: "Café", grainName: "Grão de Café Verde" },
  { id: "cocoa", name: "Cacau", grainName: "Vagem de Cacau" },
  { id: "rice", name: "Arroz", grainName: "Arroz em Casca" },
];

for (const c of crops) {
  const seed = addItem({ id: `${c.id}_seed`, name: `Semente de ${c.name}`, description: `Semente usada para plantar ${c.name}.`, category: "raw_material", subcategory: "seed", weight: 0.1, value: 1, tags: ["seed", "agriculture"] });
  addGather({ item: seed, name: `Semente de ${c.name}`, time: 2 });

  const planted = addItem({ id: `${c.id}_plant`, name: `Planta de ${c.name}`, description: `${c.name} crescendo no canteiro, pronto para a colheita.`, category: "raw_material", subcategory: "plant", weight: 1, value: 2, tags: ["plant", "agriculture"] });
  addRecipe({
    name: `Plantar ${c.name}`,
    description: `Planta sementes de ${c.name} no canteiro e espera o crescimento.`,
    category: "agricultura",
    station: "farm_plot",
    inputs: [{ item: seed, qty: 1 }, { item: water, qty: 1 }],
    outputs: [{ item: planted, qty: 1 }],
    time: 25,
    tier: 1,
  });

  const harvested = addItem({ id: `${c.id}_harvest`, name: c.grainName, description: `${c.grainName}, colhido e pronto para processamento.`, category: "raw_material", subcategory: "crop", weight: 0.5, value: 3, tags: ["food", "agriculture"] });
  addRecipe({
    name: `Colher ${c.name}`,
    category: "agricultura",
    station: "farm_plot",
    inputs: [{ item: planted, qty: 1 }],
    outputs: [{ item: harvested, qty: 3 }, { item: seed, qty: 1 }],
    time: 5,
    tier: 1,
  });
}

// trigo -> farinha -> massa -> pão -> pão torrado -> sanduíche -> sanduíche avançado
const flour = addItem({ id: "flour", name: "Farinha", description: "Farinha branca fina, moída a partir de grãos de trigo.", category: "material", subcategory: "food_ingredient", weight: 1, value: 5, tags: ["food"] });
addRecipe({ name: "Moer Farinha", description: "Mói grãos de trigo no moinho de vento até virarem farinha fina.", category: "alimentos", station: "windmill", inputs: [{ item: "wheat_harvest", qty: 4 }], outputs: [{ item: flour, qty: 2 }], time: 12, tier: 2 });

const dough = addItem({ id: "dough", name: "Massa de Pão", description: "Massa macia feita de farinha, água e sal.", category: "material", subcategory: "food_ingredient", weight: 1, value: 8, tags: ["food"] });
addRecipe({ name: "Preparar Massa", category: "alimentos", station: "kitchen_counter", inputs: [{ item: flour, qty: 2 }, { item: water, qty: 1 }, { item: salt, qty: 1 }], outputs: [{ item: dough, qty: 2 }], time: 8, tier: 2 });

const bread = addItem({ id: "bread", name: "Pão Simples", description: "Pão assado, macio e dourado por fora.", category: "food", subcategory: "baked", weight: 1, value: 12, tags: ["food", "cooked"] });
addRecipe({ name: "Assar Pão", category: "alimentos", station: "oven", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: dough, qty: 1 }], outputs: [{ item: bread, qty: 1 }], time: 15, tier: 2 });

const toastedBread = addItem({ id: "toasted_bread", name: "Pão Torrado", description: "Fatias de pão torradas até ficarem crocantes.", category: "food", subcategory: "baked", weight: 1, value: 14, tags: ["food", "cooked"] });
addRecipe({ name: "Torrar Pão", category: "alimentos", station: "campfire", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: bread, qty: 1 }], outputs: [{ item: toastedBread, qty: 1 }], time: 5, tier: 2 });

const sandwich = addItem({ id: "sandwich", name: "Sanduíche Simples", description: "Duas fatias de pão torrado com um recheio básico.", category: "food", subcategory: "meal", weight: 1, value: 20, tags: ["food", "meal"] });
addRecipe({ name: "Montar Sanduíche Simples", category: "alimentos", station: "kitchen_counter", inputs: [{ item: toastedBread, qty: 2 }, { item: "butter", qty: 1 }], outputs: [{ item: sandwich, qty: 1 }], time: 4, tier: 3 });

const sandwichDeluxe = addItem({ id: "sandwich_deluxe", name: "Sanduíche Completo", description: "Sanduíche com queijo, carne e vegetais, uma refeição completa.", category: "food", subcategory: "meal", weight: 1, value: 45, tags: ["food", "meal", "advanced"] });
addRecipe({ name: "Montar Sanduíche Completo", category: "alimentos", station: "kitchen_counter", inputs: [{ item: toastedBread, qty: 2 }, { item: "cheese", qty: 1 }, { item: "cooked_meat", qty: 1 }, { item: "corn_harvest", qty: 1 }], outputs: [{ item: sandwichDeluxe, qty: 1 }], time: 10, tier: 3 });

const feastPlatter = addItem({ id: "feast_platter", name: "Banquete Festivo", description: "Um prato luxuoso reunindo os melhores ingredientes da fazenda, uma receita avançada de prestígio.", category: "food", subcategory: "meal", weight: 3, value: 120, tags: ["food", "meal", "rare"] });
addRecipe({ name: "Preparar Banquete Festivo", category: "alimentos", station: "kitchen_counter", inputs: [{ item: sandwichDeluxe, qty: 1 }, { item: "wine", qty: 1 }, { item: "jam", qty: 1 }, { item: "fish_cooked", qty: 1 }], outputs: [{ item: feastPlatter, qty: 1 }], time: 20, tier: 5 });

// milho, açúcar, uvas
const sugar = addItem({ id: "sugar", name: "Açúcar", description: "Cristais doces extraídos da cana-de-açúcar.", category: "material", subcategory: "food_ingredient", weight: 1, value: 6, tags: ["food"] });
addRecipe({ name: "Extrair Açúcar", category: "alimentos", station: "press", inputs: [{ item: "sugarcane_harvest", qty: 3 }], outputs: [{ item: sugar, qty: 2 }], time: 10, tier: 2 });

const berries = addItem({ id: "berries", name: "Frutas Silvestres", description: "Pequenas frutas doces colhidas de arbustos selvagens.", category: "raw_material", subcategory: "fruit", weight: 0.5, value: 3, tags: ["raw", "food"] });
addGather({ item: berries, name: "Frutas Silvestres", time: 4 });
const jam = addItem({ id: "jam", name: "Geleia", description: "Frutas cozidas lentamente com açúcar até engrossar.", category: "food", subcategory: "preserve", weight: 1, value: 15, tags: ["food"] });
addRecipe({ name: "Cozinhar Geleia", category: "alimentos", station: "kitchen_counter", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: berries, qty: 3 }, { item: sugar, qty: 1 }], outputs: [{ item: jam, qty: 2 }], time: 12, tier: 3 });

const wine = addItem({ id: "wine", name: "Vinho", description: "Suco de uva fermentado lentamente.", category: "food", subcategory: "beverage", weight: 1, value: 25, tags: ["food", "beverage"] });
addRecipe({ name: "Fermentar Vinho", category: "alimentos", station: "press", inputs: [{ item: "grape_harvest", qty: 4 }], outputs: [{ item: wine, qty: 2 }], time: 40, tier: 3 });

const roastedCoffee = addItem({ id: "roasted_coffee", name: "Café Torrado", description: "Grãos de café torrados, prontos para moer.", category: "material", subcategory: "food_ingredient", weight: 0.5, value: 10, tags: ["food"] });
addRecipe({ name: "Torrar Café", category: "alimentos", station: "oven", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: "coffee_harvest", qty: 3 }], outputs: [{ item: roastedCoffee, qty: 2 }], time: 12, tier: 2 });
const coffeeDrink = addItem({ id: "coffee_drink", name: "Café Coado", description: "Bebida quente e estimulante, feita de café torrado moído e água.", category: "food", subcategory: "beverage", weight: 0.5, value: 16, tags: ["food", "beverage"] });
addRecipe({ name: "Coar Café", category: "alimentos", station: "kitchen_counter", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: roastedCoffee, qty: 1 }, { item: water, qty: 2 } ], outputs: [{ item: coffeeDrink, qty: 2 }], time: 8, tier: 2 });

const chocolate = addItem({ id: "chocolate", name: "Chocolate", description: "Cacau processado com açúcar e leite, uma iguaria doce e rica.", category: "food", subcategory: "preserve", weight: 0.5, value: 24, tags: ["food"] });
addRecipe({ name: "Produzir Chocolate", category: "alimentos", station: "kitchen_counter", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: "cocoa_harvest", qty: 3 }, { item: sugar, qty: 1 }, { item: "milk", qty: 1 } ], outputs: [{ item: chocolate, qty: 2 }], time: 15, tier: 3 });

const cookedRice = addItem({ id: "cooked_rice", name: "Arroz Cozido", description: "Arroz descascado e cozido, acompanhamento básico e versátil.", category: "food", subcategory: "cooked", weight: 1, value: 10, tags: ["food", "cooked"] });
addRecipe({ name: "Cozinhar Arroz", category: "alimentos", station: "kitchen_counter", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: "rice_harvest", qty: 2 }, { item: water, qty: 2 } ], outputs: [{ item: cookedRice, qty: 2 }], time: 12, tier: 2 });

const vegetable = addItem({ id: "vegetable", name: "Vegetais Variados", description: "Batatas, cenouras e legumes cultivados na horta.", category: "raw_material", subcategory: "crop", weight: 1, value: 3, tags: ["food", "agriculture"] });
addGather({ item: vegetable, name: "Vegetais Variados", time: 5, station: "farm_plot" });
const vegetableStew = addItem({ id: "vegetable_stew", name: "Ensopado de Vegetais", description: "Vegetais cozidos lentamente em água e sal.", category: "food", subcategory: "meal", weight: 2, value: 18, tags: ["food", "meal"] });
addRecipe({ name: "Cozinhar Ensopado", category: "alimentos", station: "kitchen_counter", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: vegetable, qty: 3 }, { item: water, qty: 1 }, { item: salt, qty: 1 }], outputs: [{ item: vegetableStew, qty: 1 }], time: 15, tier: 2 });

// ---------------------------------------------------------------------------
// 6. ANIMAIS, LATICÍNIOS, CARNE E COURO
// ---------------------------------------------------------------------------
const animals = [
  { id: "cow", name: "Vaca" },
  { id: "chicken", name: "Galinha" },
  { id: "pig", name: "Porco" },
  { id: "sheep", name: "Ovelha" },
  { id: "horse", name: "Cavalo" },
  { id: "goat", name: "Cabra" },
];
for (const a of animals) {
  const raised = addItem({ id: `${a.id}_raised`, name: `${a.name} Criada`, description: `${a.name} criada no pasto, pronta para fornecer recursos.`, category: "raw_material", subcategory: "animal", weight: 30, value: 10, tags: ["animal", "raw"] });
  addRecipe({ name: `Criar ${a.name}`, category: "pecuaria", station: "pasture", inputs: [{ item: water, qty: 1 }, { item: vegetable, qty: 1 }], outputs: [{ item: raised, qty: 1 }], time: 30, tier: 1 });
}
const rawMeat = addItem({ id: "raw_meat", name: "Carne Crua", description: "Carne fresca de animal abatido, precisa ser cozida antes de consumir.", category: "raw_material", subcategory: "meat", weight: 1, value: 6, tags: ["food", "raw"] });
addRecipe({ name: "Abater Animal para Carne", category: "pecuaria", station: "pasture", inputs: [{ item: "pig_raised", qty: 1 }], outputs: [{ item: rawMeat, qty: 4 }, { item: "hide", qty: 1 }], time: 8, tier: 1 });
const cookedMeat = addItem({ id: "cooked_meat", name: "Carne Cozida", description: "Carne grelhada na fogueira, pronta para consumo.", category: "food", subcategory: "cooked", weight: 1, value: 14, tags: ["food", "cooked"] });
addRecipe({ name: "Cozinhar Carne", category: "alimentos", station: "campfire", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: rawMeat, qty: 1 }], outputs: [{ item: cookedMeat, qty: 1 }], time: 8, tier: 1 });

const rawFish = addItem({ id: "raw_fish", name: "Peixe Cru", description: "Peixe fresco pescado em rios e lagos.", category: "raw_material", subcategory: "fish", weight: 1, value: 5, tags: ["food", "raw"] });
addGather({ item: rawFish, name: "Peixe Cru", time: 6 });
const fishCooked = addItem({ id: "fish_cooked", name: "Peixe Grelhado", description: "Peixe grelhado na fogueira, leve e saboroso.", category: "food", subcategory: "cooked", weight: 1, value: 13, tags: ["food", "cooked"] });
addRecipe({ name: "Grelhar Peixe", category: "alimentos", station: "campfire", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: rawFish, qty: 1 }], outputs: [{ item: fishCooked, qty: 1 }], time: 6, tier: 1 });

const egg = addItem({ id: "egg", name: "Ovo", description: "Ovo fresco de galinha.", category: "raw_material", subcategory: "animal_product", weight: 0.2, value: 2, tags: ["food", "raw"] });
addRecipe({ name: "Coletar Ovos", category: "pecuaria", station: "pasture", inputs: [{ item: "chicken_raised", qty: 1 }], outputs: [{ item: egg, qty: 3 }, { item: "chicken_raised", qty: 1 }], time: 4, tier: 1 });

const milk = addItem({ id: "milk", name: "Leite", description: "Leite fresco de vaca.", category: "raw_material", subcategory: "animal_product", weight: 1, value: 3, tags: ["food", "raw"] });
addRecipe({ name: "Ordenhar Vaca", category: "pecuaria", station: "pasture", inputs: [{ item: "cow_raised", qty: 1 }], outputs: [{ item: milk, qty: 4 }, { item: "cow_raised", qty: 1 }], time: 5, tier: 1 });

const butter = addItem({ id: "butter", name: "Manteiga", description: "Gordura do leite batida até solidificar.", category: "food", subcategory: "dairy", weight: 0.5, value: 8, tags: ["food"] });
addRecipe({ name: "Bater Manteiga", category: "alimentos", station: "kitchen_counter", inputs: [{ item: milk, qty: 3 }], outputs: [{ item: butter, qty: 1 }], time: 10, tier: 2 });
const cheese = addItem({ id: "cheese", name: "Queijo", description: "Leite curado e envelhecido até formar queijo.", category: "food", subcategory: "dairy", weight: 1, value: 16, tags: ["food"] });
addRecipe({ name: "Curar Queijo", category: "alimentos", station: "kitchen_counter", inputs: [{ item: milk, qty: 4 }, { item: salt, qty: 1 }], outputs: [{ item: cheese, qty: 1 }], time: 25, tier: 2 });

const wool = addItem({ id: "wool", name: "Lã", description: "Lã macia tosquiada de ovelhas.", category: "raw_material", subcategory: "fiber", weight: 0.5, value: 5, tags: ["fiber", "raw"] });
addRecipe({ name: "Tosquiar Ovelha", category: "pecuaria", station: "pasture", inputs: [{ item: "sheep_raised", qty: 1 }], outputs: [{ item: wool, qty: 3 }, { item: "sheep_raised", qty: 1 }], time: 6, tier: 1 });

const hide = addItem({ id: "hide", name: "Pele Crua", description: "Pele de animal recém-abatido, precisa ser curtida.", category: "raw_material", subcategory: "hide", weight: 2, value: 6, tags: ["raw"] });
const feather = addItem({ id: "feather", name: "Pena", description: "Pena leve de ave, usada em flechas e itens decorativos.", category: "raw_material", subcategory: "misc", weight: 0.05, value: 1, tags: ["raw"] });
addRecipe({ name: "Coletar Penas", category: "pecuaria", station: "pasture", inputs: [{ item: "chicken_raised", qty: 1 }], outputs: [{ item: feather, qty: 5 }, { item: "chicken_raised", qty: 1 }], time: 4, tier: 1 });

const horsehair = addItem({ id: "horsehair", name: "Crina de Cavalo", description: "Pelo longo e resistente da crina, usado em pincéis finos e cordas de instrumento.", category: "raw_material", subcategory: "fiber", weight: 0.1, value: 6, tags: ["fiber", "raw"] });
addRecipe({ name: "Colher Crina de Cavalo", category: "pecuaria", station: "pasture", inputs: [{ item: "horse_raised", qty: 1 }], outputs: [{ item: horsehair, qty: 3 }, { item: "horse_raised", qty: 1 }], time: 5, tier: 1 });
const fineBrush = addItem({ id: "fine_brush", name: "Pincel Fino", description: "Pincel de precisão feito com crina de cavalo, usado em trabalhos delicados.", category: "tool", subcategory: "hand_tool", weight: 0.2, value: 15, tags: ["tool"], tool: { maxDurability: 60, tier: 2 } });
addRecipe({ name: "Montar Pincel Fino", category: "ferramentas", station: "workbench", inputs: [{ item: horsehair, qty: 4 }, { item: toolHandle, qty: 1 }], outputs: [{ item: fineBrush, qty: 1 }], time: 8, tier: 2 });

const goatMilk = addItem({ id: "goat_milk", name: "Leite de Cabra", description: "Leite de cabra, mais encorpado que o de vaca.", category: "raw_material", subcategory: "animal_product", weight: 1, value: 4, tags: ["food", "raw"] });
addRecipe({ name: "Ordenhar Cabra", category: "pecuaria", station: "pasture", inputs: [{ item: "goat_raised", qty: 1 }], outputs: [{ item: goatMilk, qty: 3 }, { item: "goat_raised", qty: 1 }], time: 5, tier: 1 });
const goatCheese = addItem({ id: "goat_cheese", name: "Queijo de Cabra", description: "Queijo cremoso e forte, curado a partir do leite de cabra.", category: "food", subcategory: "dairy", weight: 1, value: 22, tags: ["food"] });
addRecipe({ name: "Curar Queijo de Cabra", category: "alimentos", station: "kitchen_counter", inputs: [{ item: goatMilk, qty: 4 }, { item: salt, qty: 1 }], outputs: [{ item: goatCheese, qty: 1 }], time: 25, tier: 2 });
const mohair = addItem({ id: "mohair", name: "Mohair", description: "Fibra macia e brilhante tosquiada de cabras, matéria-prima de tecidos de luxo.", category: "raw_material", subcategory: "fiber", weight: 0.5, value: 9, tags: ["fiber", "raw"] });
addRecipe({ name: "Tosquiar Cabra", category: "pecuaria", station: "pasture", inputs: [{ item: "goat_raised", qty: 1 }], outputs: [{ item: mohair, qty: 2 }, { item: "goat_raised", qty: 1 }], time: 6, tier: 1 });

const leather = addItem({ id: "leather", name: "Couro Curtido", description: "Pele tratada quimicamente no curtume, flexível e durável.", category: "material", subcategory: "leather", weight: 1, value: 14, tags: ["leather"] });
addRecipe({ name: "Curtir Couro", category: "couro", station: "tannery", inputs: [{ item: hide, qty: 1 }, { item: salt, qty: 1 }, { item: water, qty: 1 }], outputs: [{ item: leather, qty: 1 }], time: 20, tier: 2 });
const leatherStrap = addItem({ id: "leather_strap", name: "Tira de Couro", description: "Tira fina de couro usada para amarrar e reforçar equipamentos.", category: "component", subcategory: "leather", weight: 0.2, value: 4, tags: ["leather", "component"] });
addRecipe({ name: "Cortar Tiras de Couro", category: "couro", station: "workbench", inputs: [{ item: leather, qty: 1 }], outputs: [{ item: leatherStrap, qty: 4 }], time: 4, tier: 2 });
const leatherBoots = addItem({ id: "leather_boots", name: "Botas de Couro", description: "Botas resistentes feitas de couro curtido.", category: "equipment", subcategory: "armor", weight: 2, value: 30, tags: ["equipment"] });
addRecipe({ name: "Costurar Botas de Couro", category: "couro", station: "workbench", inputs: [{ item: leather, qty: 3 }, { item: leatherStrap, qty: 2 }], outputs: [{ item: leatherBoots, qty: 1 }], time: 15, tier: 2 });
const leatherArmor = addItem({ id: "leather_armor", name: "Armadura de Couro", description: "Peitoral de couro reforçado, proteção básica.", category: "equipment", subcategory: "armor", weight: 5, value: 60, tags: ["equipment"] });
addRecipe({ name: "Costurar Armadura de Couro", category: "couro", station: "workbench", inputs: [{ item: leather, qty: 6 }, { item: leatherStrap, qty: 4 }], outputs: [{ item: leatherArmor, qty: 1 }], time: 30, tier: 3 });

// ---------------------------------------------------------------------------
// 6.5 SELEÇÃO ARTIFICIAL DE RAÇAS — cria uma raça especializada a partir do
// animal genérico (seleção de gerações com traço desejado), espelhando pares
// reais de seleção artificial: leiteira x corte, lã x carne, poedeira x
// corte, leiteira x fibra, magra x gordurosa. A raça especializada substitui
// o animal genérico numa versão melhorada da coleta correspondente.
// ---------------------------------------------------------------------------
const cowDairyBreed = addItem({ id: "cow_dairy_breed", name: "Vaca Holstein", description: "Raça bovina selecionada há gerações para altíssima produção de leite.", category: "raw_material", subcategory: "animal", weight: 32, value: 25, tags: ["animal", "raw"] });
addRecipe({ name: "Selecionar Vaca Leiteira (Holstein)", category: "pecuaria", station: "pasture", inputs: [{ item: "cow_raised", qty: 1 }, { item: vegetable, qty: 2 }, { item: water, qty: 2 }], outputs: [{ item: cowDairyBreed, qty: 1 }], time: 40, tier: 2 });
addRecipe({ name: "Ordenhar Vaca Holstein", category: "pecuaria", station: "pasture", inputs: [{ item: cowDairyBreed, qty: 1 }], outputs: [{ item: milk, qty: 8 }, { item: cowDairyBreed, qty: 1 }], time: 5, tier: 2 });

const cowBeefBreed = addItem({ id: "cow_beef_breed", name: "Vaca Angus", description: "Raça bovina selecionada para marmoreio de gordura e qualidade de carne.", category: "raw_material", subcategory: "animal", weight: 35, value: 25, tags: ["animal", "raw"] });
addRecipe({ name: "Selecionar Vaca de Corte (Angus)", category: "pecuaria", station: "pasture", inputs: [{ item: "cow_raised", qty: 1 }, { item: vegetable, qty: 2 }, { item: water, qty: 2 }], outputs: [{ item: cowBeefBreed, qty: 1 }], time: 40, tier: 2 });
const premiumBeef = addItem({ id: "premium_beef", name: "Carne Marmorizada", description: "Corte nobre de carne bovina, com veios de gordura que a deixam mais macia e saborosa.", category: "raw_material", subcategory: "meat", weight: 1, value: 12, tags: ["food", "raw"] });
addRecipe({ name: "Abater Vaca Angus", category: "pecuaria", station: "pasture", inputs: [{ item: cowBeefBreed, qty: 1 }], outputs: [{ item: premiumBeef, qty: 3 }, { item: hide, qty: 1 }], time: 10, tier: 2 });
const premiumBeefCooked = addItem({ id: "premium_beef_cooked", name: "Carne Marmorizada Grelhada", description: "Corte nobre grelhado no ponto, muito mais nutritivo que a carne comum.", category: "food", subcategory: "cooked", weight: 1, value: 26, tags: ["food", "cooked"] });
addRecipe({ name: "Grelhar Carne Marmorizada", category: "alimentos", station: "campfire", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: premiumBeef, qty: 1 }], outputs: [{ item: premiumBeefCooked, qty: 1 }], time: 8, tier: 2 });

const sheepWoolBreed = addItem({ id: "sheep_wool_breed", name: "Ovelha Merino", description: "Raça ovina selecionada para produzir lã fina e densa.", category: "raw_material", subcategory: "animal", weight: 28, value: 22, tags: ["animal", "raw"] });
addRecipe({ name: "Selecionar Ovelha Merino", category: "pecuaria", station: "pasture", inputs: [{ item: "sheep_raised", qty: 1 }, { item: vegetable, qty: 2 }, { item: water, qty: 2 }], outputs: [{ item: sheepWoolBreed, qty: 1 }], time: 40, tier: 2 });
const fineWool = addItem({ id: "fine_wool", name: "Lã Fina de Merino", description: "Lã excepcionalmente fina e macia, muito valorizada na tecelagem.", category: "raw_material", subcategory: "fiber", weight: 0.5, value: 12, tags: ["fiber", "raw", "luxury"] });
addRecipe({ name: "Tosquiar Ovelha Merino", category: "pecuaria", station: "pasture", inputs: [{ item: sheepWoolBreed, qty: 1 }], outputs: [{ item: fineWool, qty: 4 }, { item: sheepWoolBreed, qty: 1 }], time: 6, tier: 2 });
addRecipe({ name: "Fiar Lã Fina", category: "textil", station: "workbench", inputs: [{ item: fineWool, qty: 2 }], outputs: [{ item: "thread", qty: 5 }], time: 6, tier: 2 });

const sheepMeatBreed = addItem({ id: "sheep_meat_breed", name: "Ovelha Suffolk", description: "Raça ovina selecionada para crescimento rápido e produção de carne.", category: "raw_material", subcategory: "animal", weight: 30, value: 22, tags: ["animal", "raw"] });
addRecipe({ name: "Selecionar Ovelha Suffolk", category: "pecuaria", station: "pasture", inputs: [{ item: "sheep_raised", qty: 1 }, { item: vegetable, qty: 2 }, { item: water, qty: 2 }], outputs: [{ item: sheepMeatBreed, qty: 1 }], time: 40, tier: 2 });
addRecipe({ name: "Abater Ovelha Suffolk", category: "pecuaria", station: "pasture", inputs: [{ item: sheepMeatBreed, qty: 1 }], outputs: [{ item: rawMeat, qty: 3 }, { item: hide, qty: 1 }], time: 10, tier: 2 });

const chickenLayerBreed = addItem({ id: "chicken_layer_breed", name: "Galinha Leghorn", description: "Raça de galinha selecionada para altíssima postura de ovos.", category: "raw_material", subcategory: "animal", weight: 3, value: 18, tags: ["animal", "raw"] });
addRecipe({ name: "Selecionar Galinha Poedeira (Leghorn)", category: "pecuaria", station: "pasture", inputs: [{ item: "chicken_raised", qty: 1 }, { item: vegetable, qty: 2 }, { item: water, qty: 1 }], outputs: [{ item: chickenLayerBreed, qty: 1 }], time: 35, tier: 2 });
addRecipe({ name: "Coletar Ovos de Galinha Leghorn", category: "pecuaria", station: "pasture", inputs: [{ item: chickenLayerBreed, qty: 1 }], outputs: [{ item: egg, qty: 6 }, { item: chickenLayerBreed, qty: 1 }], time: 4, tier: 2 });

const chickenBroilerBreed = addItem({ id: "chicken_broiler_breed", name: "Galinha Cornish Cross", description: "Raça de galinha selecionada para ganho de peso rápido e peito volumoso.", category: "raw_material", subcategory: "animal", weight: 4, value: 18, tags: ["animal", "raw"] });
addRecipe({ name: "Selecionar Galinha de Corte (Cornish Cross)", category: "pecuaria", station: "pasture", inputs: [{ item: "chicken_raised", qty: 1 }, { item: vegetable, qty: 2 }, { item: water, qty: 1 }], outputs: [{ item: chickenBroilerBreed, qty: 1 }], time: 35, tier: 2 });
addRecipe({ name: "Abater Galinha Cornish Cross", category: "pecuaria", station: "pasture", inputs: [{ item: chickenBroilerBreed, qty: 1 }], outputs: [{ item: rawMeat, qty: 2 }], time: 6, tier: 2 });

const goatDairyBreed = addItem({ id: "goat_dairy_breed", name: "Cabra Saanen", description: "Raça caprina selecionada para alta produção de leite.", category: "raw_material", subcategory: "animal", weight: 25, value: 20, tags: ["animal", "raw"] });
addRecipe({ name: "Selecionar Cabra Leiteira (Saanen)", category: "pecuaria", station: "pasture", inputs: [{ item: "goat_raised", qty: 1 }, { item: vegetable, qty: 2 }, { item: water, qty: 2 }], outputs: [{ item: goatDairyBreed, qty: 1 }], time: 40, tier: 2 });
addRecipe({ name: "Ordenhar Cabra Saanen", category: "pecuaria", station: "pasture", inputs: [{ item: goatDairyBreed, qty: 1 }], outputs: [{ item: goatMilk, qty: 6 }, { item: goatDairyBreed, qty: 1 }], time: 5, tier: 2 });

const goatFiberBreed = addItem({ id: "goat_fiber_breed", name: "Cabra Angorá", description: "Raça caprina selecionada para produção abundante de mohair.", category: "raw_material", subcategory: "animal", weight: 24, value: 20, tags: ["animal", "raw"] });
addRecipe({ name: "Selecionar Cabra de Fibra (Angorá)", category: "pecuaria", station: "pasture", inputs: [{ item: "goat_raised", qty: 1 }, { item: vegetable, qty: 2 }, { item: water, qty: 2 }], outputs: [{ item: goatFiberBreed, qty: 1 }], time: 40, tier: 2 });
addRecipe({ name: "Tosquiar Cabra Angorá", category: "pecuaria", station: "pasture", inputs: [{ item: goatFiberBreed, qty: 1 }], outputs: [{ item: mohair, qty: 4 }, { item: goatFiberBreed, qty: 1 }], time: 6, tier: 2 });

const pigLeanBreed = addItem({ id: "pig_lean_breed", name: "Porco Yorkshire", description: "Raça suína selecionada para carne magra e crescimento rápido.", category: "raw_material", subcategory: "animal", weight: 28, value: 20, tags: ["animal", "raw"] });
addRecipe({ name: "Selecionar Porco Magro (Yorkshire)", category: "pecuaria", station: "pasture", inputs: [{ item: "pig_raised", qty: 1 }, { item: vegetable, qty: 2 }, { item: water, qty: 1 }], outputs: [{ item: pigLeanBreed, qty: 1 }], time: 35, tier: 2 });
addRecipe({ name: "Abater Porco Yorkshire", category: "pecuaria", station: "pasture", inputs: [{ item: pigLeanBreed, qty: 1 }], outputs: [{ item: rawMeat, qty: 6 }, { item: hide, qty: 1 }], time: 10, tier: 2 });

const pigFatBreed = addItem({ id: "pig_fat_breed", name: "Porco Mangalitsa", description: "Raça suína selecionada há séculos para acúmulo de gordura de alta qualidade.", category: "raw_material", subcategory: "animal", weight: 30, value: 20, tags: ["animal", "raw"] });
addRecipe({ name: "Selecionar Porco Gorduroso (Mangalitsa)", category: "pecuaria", station: "pasture", inputs: [{ item: "pig_raised", qty: 1 }, { item: vegetable, qty: 2 }, { item: water, qty: 1 }], outputs: [{ item: pigFatBreed, qty: 1 }], time: 35, tier: 2 });
const rawFat = addItem({ id: "raw_fat", name: "Gordura Animal", description: "Gordura crua de porco, precisa ser derretida antes de usar.", category: "raw_material", subcategory: "fat", weight: 1, value: 5, tags: ["raw"] });
addRecipe({ name: "Abater Porco Mangalitsa", category: "pecuaria", station: "pasture", inputs: [{ item: pigFatBreed, qty: 1 }], outputs: [{ item: rawFat, qty: 3 }, { item: hide, qty: 1 }], time: 10, tier: 2 });

// ---------------------------------------------------------------------------
// 7. TÊXTEIS — algodão/linho/lã -> fibra -> fio -> tecido -> roupas
// ---------------------------------------------------------------------------
const thread = addItem({ id: "thread", name: "Fio de Tecido", description: "Fibras torcidas em fio contínuo, pronto para tecer.", category: "material", subcategory: "textile", weight: 0.2, value: 4, tags: ["textile"] });
addRecipe({ name: "Fiar Algodão", category: "textil", station: "workbench", inputs: [{ item: "cotton_harvest", qty: 2 }], outputs: [{ item: thread, qty: 2 }], time: 6, tier: 2 });
addRecipe({ name: "Fiar Linho", category: "textil", station: "workbench", inputs: [{ item: "flax_harvest", qty: 2 }], outputs: [{ item: thread, qty: 2 }], time: 6, tier: 2 });
addRecipe({ name: "Fiar Lã", category: "textil", station: "workbench", inputs: [{ item: wool, qty: 2 }], outputs: [{ item: thread, qty: 3 }], time: 6, tier: 2 });

const cloth = addItem({ id: "cloth", name: "Tecido", description: "Pano tecido a partir de fios, base de roupas e sacos.", category: "material", subcategory: "textile", weight: 0.5, value: 10, tags: ["textile"] });
addRecipe({ name: "Tecer Tecido", category: "textil", station: "loom", inputs: [{ item: thread, qty: 3 }], outputs: [{ item: cloth, qty: 1 }], time: 10, tier: 2 });

const dyedCloth = addItem({ id: "dyed_cloth", name: "Tecido Tingido", description: "Tecido tingido com pigmentos naturais de frutas.", category: "material", subcategory: "textile", weight: 0.5, value: 18, tags: ["textile"] });
addRecipe({ name: "Tingir Tecido", category: "textil", station: "loom", inputs: [{ item: cloth, qty: 1 }, { item: berries, qty: 2 }], outputs: [{ item: dyedCloth, qty: 1 }], time: 8, tier: 3 });

const cashmereThread = addItem({ id: "cashmere_thread", name: "Fio de Mohair", description: "Fio fiado a partir de mohair, extremamente macio.", category: "material", subcategory: "textile", weight: 0.2, value: 12, tags: ["textile", "luxury"] });
addRecipe({ name: "Fiar Mohair", category: "textil", station: "workbench", inputs: [{ item: mohair, qty: 2 }], outputs: [{ item: cashmereThread, qty: 2 }], time: 8, tier: 2 });
const cashmereCloth = addItem({ id: "cashmere_cloth", name: "Tecido de Cashmere", description: "Tecido de luxo, leve e extremamente macio, tecido a partir de mohair.", category: "material", subcategory: "textile", weight: 0.4, value: 35, tags: ["textile", "luxury"] });
addRecipe({ name: "Tecer Cashmere", category: "textil", station: "loom", inputs: [{ item: cashmereThread, qty: 3 }], outputs: [{ item: cashmereCloth, qty: 1 }], time: 15, tier: 3 });

const clothShirt = addItem({ id: "cloth_shirt", name: "Camisa de Tecido", description: "Camisa simples costurada em tecido.", category: "equipment", subcategory: "clothing", weight: 1, value: 20, tags: ["equipment", "clothing"] });
addRecipe({ name: "Costurar Camisa", category: "textil", station: "workbench", inputs: [{ item: cloth, qty: 3 }], outputs: [{ item: clothShirt, qty: 1 }], time: 12, tier: 2 });
const dyedShirt = addItem({ id: "dyed_shirt", name: "Camisa Tingida", description: "Camisa costurada em tecido tingido, com cor vibrante e uniforme.", category: "equipment", subcategory: "clothing", weight: 1, value: 32, tags: ["equipment", "clothing"] });
addRecipe({ name: "Costurar Camisa Tingida", category: "textil", station: "workbench", inputs: [{ item: dyedCloth, qty: 3 }], outputs: [{ item: dyedShirt, qty: 1 }], time: 12, tier: 3 });
const cashmereSweater = addItem({ id: "cashmere_sweater", name: "Suéter de Cashmere", description: "Suéter de luxo tecido em cashmere, extremamente macio e quente.", category: "equipment", subcategory: "clothing", weight: 1, value: 60, tags: ["equipment", "clothing", "luxury"] });
addRecipe({ name: "Costurar Suéter de Cashmere", category: "textil", station: "workbench", inputs: [{ item: cashmereCloth, qty: 3 }], outputs: [{ item: cashmereSweater, qty: 1 }], time: 18, tier: 3 });
const backpack = addItem({ id: "backpack", name: "Mochila", description: "Mochila de tecido reforçado com couro, aumenta a capacidade de carga.", category: "equipment", subcategory: "gear", weight: 2, value: 40, tags: ["equipment"] });
addRecipe({ name: "Costurar Mochila", category: "textil", station: "workbench", inputs: [{ item: cloth, qty: 4 }, { item: leather, qty: 2 }, { item: leatherStrap, qty: 2 }], outputs: [{ item: backpack, qty: 1 }], time: 20, tier: 3 });
const toolBelt = addItem({ id: "tool_belt", name: "Cinto de Ferramentas", description: "Cinto de couro com compartimentos para ferramentas.", category: "equipment", subcategory: "gear", weight: 1, value: 35, tags: ["equipment"] });
addRecipe({ name: "Costurar Cinto de Ferramentas", category: "couro", station: "workbench", inputs: [{ item: leather, qty: 3 }, { item: leatherStrap, qty: 3 }], outputs: [{ item: toolBelt, qty: 1 }], time: 15, tier: 3 });

// ---------------------------------------------------------------------------
// 8. MÁQUINAS E FÁBRICA (fim de jogo)
// ---------------------------------------------------------------------------
const engine = addItem({ id: "engine", name: "Motor", description: "Conjunto mecânico que converte combustível em movimento.", category: "machine_part", subcategory: "machine", weight: 20, value: 150, tags: ["machine", "component"] });
addRecipe({ name: "Montar Motor", category: "maquinas", station: "assembler", tools: ["hammer"], inputs: [{ item: metalGear, qty: 4 }, { item: metalPlate, qty: 4 }, { item: lubricant, qty: 2 }], outputs: [{ item: engine, qty: 1 }], time: 40, tier: 5 });

const generator = addItem({ id: "generator", name: "Gerador", description: "Converte combustível em energia para alimentar máquinas.", category: "machine_part", subcategory: "machine", weight: 25, value: 180, tags: ["machine", "component"] });
addRecipe({ name: "Montar Gerador", category: "maquinas", station: "assembler", inputs: [{ item: engine, qty: 1 }, { item: wire, qty: 6 }, { item: metalPlate, qty: 2 }], outputs: [{ item: generator, qty: 1 }], time: 45, tier: 5 });

const crusherMachine = addItem({ id: "crusher_machine", name: "Máquina Trituradora", description: "Automatiza a britagem de minérios e pedras em larga escala.", category: "machine", subcategory: "machine", weight: 40, value: 220, tags: ["machine"] });
addRecipe({ name: "Montar Trituradora", category: "maquinas", station: "assembler", inputs: [{ item: metalGear, qty: 6 }, { item: metalPlate, qty: 6 }, { item: engine, qty: 1 }], outputs: [{ item: crusherMachine, qty: 1 }], time: 50, tier: 5 });

const mixerMachine = addItem({ id: "mixer_machine", name: "Máquina Misturadora", description: "Automatiza a mistura de ingredientes em produção de alimentos e química.", category: "machine", subcategory: "machine", weight: 35, value: 200, tags: ["machine"] });
addRecipe({ name: "Montar Misturadora", category: "maquinas", station: "assembler", inputs: [{ item: metalGear, qty: 4 }, { item: metalPlate, qty: 5 }, { item: wire, qty: 4 }], outputs: [{ item: mixerMachine, qty: 1 }], time: 45, tier: 5 });

const conveyorBelt = addItem({ id: "conveyor_belt", name: "Esteira Transportadora", description: "Move itens automaticamente entre estações de produção.", category: "machine_part", subcategory: "machine", weight: 10, value: 90, tags: ["machine", "component"] });
addRecipe({ name: "Montar Esteira Transportadora", category: "maquinas", station: "assembler", inputs: [{ item: metalGear, qty: 2 }, { item: leather, qty: 2 }, { item: plastic, qty: 2 }], outputs: [{ item: conveyorBelt, qty: 1 }], time: 25, tier: 5 });

const factoryItem = addItem({ id: "factory_core", name: "Núcleo de Fábrica", description: "O núcleo definitivo que une motores, geradores e esteiras em uma fábrica automatizada — o topo absoluto da cadeia produtiva.", category: "machine", subcategory: "endgame", weight: 100, value: 1000, tags: ["machine", "endgame", "rare"] });
addRecipe({
  name: "Construir Núcleo de Fábrica",
  category: "maquinas",
  station: "factory",
  inputs: [
    { item: engine, qty: 2 },
    { item: generator, qty: 2 },
    { item: crusherMachine, qty: 1 },
    { item: mixerMachine, qty: 1 },
    { item: conveyorBelt, qty: 4 },
    { item: steelIngot, qty: 10 },
  ],
  outputs: [{ item: factoryItem, qty: 1 }],
  time: 90,
  tier: 6,
});

// ---------------------------------------------------------------------------
// 9. ESTAÇÕES CONSTRUÍVEIS COMO ITENS (para permitir craftar/"desbloquear")
// ---------------------------------------------------------------------------
const stationBuilds = [
  { stationId: "campfire", name: "Fogueira", inputs: [{ item: stone, qty: 5 }, { item: genericPlank, qty: 3 }], time: 10, tier: 1, buildStation: "hand" },
  { stationId: "workbench", name: "Bancada de Trabalho", inputs: [{ item: genericPlank, qty: 6 }], time: 10, tier: 1, buildStation: "hand" },
  { stationId: "sawmill", name: "Serraria", inputs: [{ item: genericPlank, qty: 10 }, { item: stoneHammer, qty: 0 }], time: 20, tier: 2, buildStation: "workbench" },
  { stationId: "charcoal_kiln", name: "Forno de Carvão", inputs: [{ item: stoneBrick, qty: 10 }], time: 25, tier: 2, buildStation: "workbench" },
  { stationId: "stonecutter", name: "Cortador de Pedra", inputs: [{ item: cobblestone, qty: 8 }], time: 15, tier: 1, buildStation: "workbench" },
  { stationId: "furnace", name: "Forno de Fundição", inputs: [{ item: stoneBrick, qty: 15 }], time: 25, tier: 2, buildStation: "workbench" },
  { stationId: "blast_furnace", name: "Alto-Forno", inputs: [{ item: brick, qty: 25 }, { item: "iron_ingot", qty: 10 }], time: 60, tier: 4, buildStation: "furnace" },
  { stationId: "forge", name: "Forja", inputs: [{ item: stoneBrick, qty: 10 }, { item: "iron_ingot", qty: 4 }], time: 30, tier: 3, buildStation: "furnace" },
  { stationId: "anvil_station", name: "Bigorna", inputs: [{ item: "iron_ingot", qty: 8 }], time: 25, tier: 3, buildStation: "forge" },
  { stationId: "windmill", name: "Moinho de Vento", inputs: [{ item: genericPlank, qty: 15 }, { item: cobblestone, qty: 10 }], time: 35, tier: 2, buildStation: "workbench" },
  { stationId: "oven", name: "Forno de Padaria", inputs: [{ item: brick, qty: 15 }], time: 25, tier: 2, buildStation: "workbench" },
  { stationId: "kitchen_counter", name: "Bancada de Cozinha", inputs: [{ item: genericPlank, qty: 8 }], time: 12, tier: 1, buildStation: "workbench" },
  { stationId: "loom", name: "Tear", inputs: [{ item: genericPlank, qty: 10 } ], time: 20, tier: 2, buildStation: "workbench" },
  { stationId: "tannery", name: "Curtume", inputs: [{ item: genericPlank, qty: 8 }, { item: ceramicPot, qty: 2 }], time: 20, tier: 2, buildStation: "workbench" },
  { stationId: "press", name: "Prensa", inputs: [{ item: genericPlank, qty: 12 }, { item: "iron_ingot", qty: 2 }], time: 25, tier: 2, buildStation: "workbench" },
  { stationId: "chemistry_lab", name: "Laboratório Químico", inputs: [{ item: glass, qty: 10 }, { item: "steel_ingot", qty: 4 }], time: 50, tier: 4, buildStation: "forge" },
  { stationId: "refinery", name: "Refinaria", inputs: [{ item: metalPlate, qty: 12 }, { item: "steel_ingot", qty: 6 }], time: 60, tier: 4, buildStation: "forge" },
  { stationId: "assembler", name: "Montadora", inputs: [{ item: metalGear, qty: 10 }, { item: metalPlate, qty: 10 }, { item: wire, qty: 10 }], time: 70, tier: 5, buildStation: "anvil_station" },
  { stationId: "factory", name: "Fábrica", inputs: [{ item: steelIngot, qty: 30 }, { item: metalGear, qty: 20 }, { item: conveyorBelt, qty: 4 }], time: 120, tier: 6, buildStation: "assembler" },
  { stationId: "farm_plot", name: "Canteiro de Cultivo", inputs: [{ item: genericPlank, qty: 4 }], time: 8, tier: 1, buildStation: "hand" },
  { stationId: "pasture", name: "Pasto", inputs: [{ item: genericPlank, qty: 6 }], time: 10, tier: 1, buildStation: "hand" },
  { stationId: "well", name: "Poço", inputs: [{ item: stoneBrick, qty: 12 }], time: 20, tier: 1, buildStation: "workbench" },
];

function registerStationBuild(sb) {
  const stationBuildingItem = addItem({
    id: `station_${sb.stationId}`,
    name: sb.name,
    description: `${sb.name} construída, funciona como estação de produção quando montada.`,
    category: "station",
    subcategory: "building",
    weight: 50,
    value: sb.tier * 30,
    tags: ["station"],
  });
  const recipeId = addRecipe({
    name: `Construir ${sb.name}`,
    description: `Constrói a estação "${sb.name}".`,
    category: "estacoes",
    station: sb.buildStation,
    inputs: sb.inputs.filter((i) => i.qty > 0),
    outputs: [{ item: stationBuildingItem, qty: 1 }],
    time: sb.time,
    tier: sb.tier,
  });
  const st = stations.find((s) => s.id === sb.stationId);
  if (st) st.buildRecipe = recipeId;
}

for (const sb of stationBuilds) registerStationBuild(sb);

// ---------------------------------------------------------------------------
// 10. ITENS RAROS / AVANÇADOS
// ---------------------------------------------------------------------------
const cutGem = addItem({ id: "cut_gem", name: "Gema Lapidada", description: "Quartzo lapidado com precisão, brilha intensamente.", category: "material", subcategory: "gem", weight: 0.2, value: 60, tags: ["gem", "rare"] });
addRecipe({ name: "Lapidar Gema", category: "raros", station: "chemistry_lab", tools: ["hammer"], inputs: [{ item: quartz, qty: 2 }], outputs: [{ item: cutGem, qty: 1 }], time: 25, tier: 4 });

const goldenRing = addItem({ id: "golden_ring", name: "Anel de Ouro", description: "Anel finamente trabalhado em ouro puro.", category: "equipment", subcategory: "jewelry", weight: 0.1, value: 150, tags: ["rare", "jewelry"] });
addRecipe({ name: "Forjar Anel de Ouro", category: "raros", station: "anvil_station", tools: ["hammer"], inputs: [{ item: "gold_ingot", qty: 2 }], outputs: [{ item: goldenRing, qty: 1 }], time: 30, tier: 4 });

const silverAmulet = addItem({ id: "silver_amulet", name: "Amuleto de Prata", description: "Amuleto de prata cravejado com uma gema lapidada.", category: "equipment", subcategory: "jewelry", weight: 0.2, value: 220, tags: ["rare", "jewelry"] });
addRecipe({ name: "Forjar Amuleto de Prata", category: "raros", station: "anvil_station", tools: ["hammer"], inputs: [{ item: "silver_ingot", qty: 2 }, { item: cutGem, qty: 1 }], outputs: [{ item: silverAmulet, qty: 1 }], time: 35, tier: 4 });

const platinumBracelet = addItem({ id: "platinum_bracelet", name: "Bracelete de Platina", description: "Bracelete de platina pura, metal precioso raro e resistente à corrosão — o mais nobre dos metais para joalheria.", category: "equipment", subcategory: "jewelry", weight: 0.2, value: 320, tags: ["rare", "jewelry"] });
addRecipe({ name: "Forjar Bracelete de Platina", category: "raros", station: "anvil_station", tools: ["hammer"], inputs: [{ item: "platinum_ingot", qty: 2 }, { item: cutGem, qty: 1 }], outputs: [{ item: platinumBracelet, qty: 1 }], time: 35, tier: 5 });

const nickelCoin = addItem({ id: "nickel_coin", name: "Moeda de Cuproníquel", description: "Moeda cunhada em liga de cobre e níquel, resistente à corrosão — a mesma composição usada em moedas reais.", category: "material", subcategory: "coin", weight: 0.1, value: 10, tags: ["rare", "trade"] });
addRecipe({ name: "Cunhar Moeda de Cuproníquel", category: "raros", station: "anvil_station", tools: ["hammer"], inputs: [{ item: "nickel_ingot", qty: 1 }, { item: "copper_ingot", qty: 1 }], outputs: [{ item: nickelCoin, qty: 4 }], time: 20, tier: 4 });

const coinNecklace = addItem({ id: "coin_necklace", name: "Colar de Moedas", description: "Colar artesanal enfiando moedas de cuproníquel numa tira de couro.", category: "equipment", subcategory: "jewelry", weight: 0.3, value: 55, tags: ["rare", "jewelry"] });
addRecipe({ name: "Enfiar Colar de Moedas", category: "raros", station: "workbench", inputs: [{ item: nickelCoin, qty: 4 }, { item: "leather_strap", qty: 1 }], outputs: [{ item: coinNecklace, qty: 1 }], time: 12, tier: 4 });

const enchantedBlade = addItem({ id: "enchanted_blade", name: "Lâmina Encantada", description: "Espada de aço retrabalhada com ouro e uma gema, lendária entre os artesãos.", category: "equipment", subcategory: "weapon", weight: 4, value: 500, tags: ["rare", "weapon", "legendary"] });
addRecipe({ name: "Forjar Lâmina Encantada", category: "raros", station: "anvil_station", tools: ["hammer"], inputs: [{ item: "steel_sword", qty: 1 }, { item: "gold_ingot", qty: 2 }, { item: cutGem, qty: 1 } ], outputs: [{ item: enchantedBlade, qty: 1 }], time: 60, tier: 5 });

const masterworkHammer = addItem({ id: "masterwork_hammer", name: "Martelo Primoroso", description: "Martelo de mestre ferreiro, forjado em aço e prata para durar gerações.", category: "tool", subcategory: "hand_tool", weight: 5, value: 400, tags: ["rare", "tool"], tool: { maxDurability: 600, tier: 5 } });
addRecipe({ name: "Forjar Martelo Primoroso", category: "raros", station: "anvil_station", tools: ["hammer"], inputs: [{ item: "steel_ingot", qty: 4 }, { item: "silver_ingot", qty: 2 }, { item: toolHandle, qty: 1 }], outputs: [{ item: masterworkHammer, qty: 1 }], time: 50, tier: 5 });

const diamond = addItem({ id: "diamond", name: "Diamante", description: "Carbono puro cristalizado sob calor e pressão extremos — o material mais raro e cobiçado.", category: "material", subcategory: "gem", weight: 0.1, value: 800, tags: ["rare", "gem", "endgame"] });
addRecipe({ name: "Sintetizar Diamante", description: "Submete carvão puro a calor e pressão extremos no laboratório químico até formar um diamante.", category: "raros", station: "chemistry_lab", fuel: [{ item: coal, qty: 4 }], inputs: [{ item: charcoalGeneric, qty: 6 }], outputs: [{ item: diamond, qty: 1 }], time: 120, tier: 6, energy: 3000 });

const ancientRelic = addItem({ id: "ancient_relic", name: "Relíquia Ancestral", description: "Um artefato misterioso reunindo os materiais mais raros conhecidos pelo artesão. Símbolo máximo de maestria em produção.", category: "trophy", subcategory: "endgame", weight: 2, value: 2000, tags: ["rare", "endgame", "trophy"] });
addRecipe({ name: "Montar Relíquia Ancestral", category: "raros", station: "assembler", inputs: [{ item: diamond, qty: 1 }, { item: enchantedBlade, qty: 1 }, { item: masterworkHammer, qty: 1 }], outputs: [{ item: ancientRelic, qty: 1 }], time: 180, tier: 6 });

const trophy = addItem({ id: "trophy", name: "Troféu do Artesão", description: "Um troféu concedido a quem domina toda a cadeia produtiva, do trigo à fábrica.", category: "trophy", subcategory: "endgame", weight: 5, value: 5000, tags: ["rare", "endgame", "trophy"] });
addRecipe({ name: "Erguer Troféu do Artesão", category: "raros", station: "factory", inputs: [{ item: ancientRelic, qty: 1 }, { item: factoryItem, qty: 1 }], outputs: [{ item: trophy, qty: 1 }], time: 60, tier: 6 });

// ---------------------------------------------------------------------------
// 11. HERVAS, MEDICINA, ILUMINAÇÃO, ARCOS E MAIS CONSTRUÇÃO
// ---------------------------------------------------------------------------
const herb = addItem({ id: "medicinal_herb", name: "Erva Medicinal", description: "Planta silvestre com propriedades curativas.", category: "raw_material", subcategory: "herb", weight: 0.2, value: 4, tags: ["raw", "medicine"] });
addGather({ item: herb, name: "Erva Medicinal", time: 5 });
const bandage = addItem({ id: "bandage", name: "Bandagem", description: "Tira de tecido limpa usada para estancar ferimentos.", category: "consumable", subcategory: "medicine", weight: 0.2, value: 8, tags: ["medicine"] });
addRecipe({ name: "Preparar Bandagem", category: "medicina", station: "kitchen_counter", inputs: [{ item: cloth, qty: 1 }, { item: herb, qty: 1 }], outputs: [{ item: bandage, qty: 2 }], time: 6, tier: 2 });
const healingSalve = addItem({ id: "healing_salve", name: "Pomada Curativa", description: "Pomada concentrada feita de ervas e resina.", category: "consumable", subcategory: "medicine", weight: 0.3, value: 18, tags: ["medicine"] });
addRecipe({ name: "Preparar Pomada Curativa", category: "medicina", station: "chemistry_lab", inputs: [{ item: herb, qty: 3 }, { item: resin, qty: 1 } ], outputs: [{ item: healingSalve, qty: 1 }], time: 15, tier: 3 });

const torch = addItem({ id: "torch", name: "Tocha", description: "Cabo de madeira envolto em pano embebido em óleo, ilumina a escuridão.", category: "tool", subcategory: "light", weight: 0.5, value: 6, tags: ["light"], tool: { maxDurability: 30, tier: 1 } });
addRecipe({ name: "Fazer Tocha", category: "iluminacao", station: "hand", inputs: [{ item: toolHandle, qty: 1 }, { item: cloth, qty: 1 }, { item: lampOil, qty: 1 }], outputs: [{ item: torch, qty: 2 }], time: 4, tier: 2 });
const lantern = addItem({ id: "lantern", name: "Lanterna a Óleo", description: "Lanterna de vidro e metal, iluminação estável e duradoura.", category: "tool", subcategory: "light", weight: 1, value: 25, tags: ["light"], tool: { maxDurability: 100, tier: 2 } });
addRecipe({ name: "Montar Lanterna a Óleo", category: "iluminacao", station: "workbench", tools: ["hammer"], inputs: [{ item: glass, qty: 2 }, { item: "iron_ingot", qty: 1 }, { item: lampOil, qty: 2 }], outputs: [{ item: lantern, qty: 1 }], time: 15, tier: 3 });

const bowWood = addItem({ id: "wooden_bow", name: "Arco de Madeira", description: "Arco simples talhado em madeira flexível com corda de fibra.", category: "equipment", subcategory: "weapon", weight: 2, value: 40, tags: ["weapon"] });
addRecipe({ name: "Talhar Arco de Madeira", category: "armas", station: "workbench", tools: ["stone_hammer"], inputs: [{ item: genericPlank, qty: 3 }, { item: thread, qty: 2 } ], outputs: [{ item: bowWood, qty: 1 }], time: 20, tier: 2 });
const arrow = addItem({ id: "arrow", name: "Flecha", description: "Flecha com ponta de pedra ou metal e penas para estabilizar o voo.", category: "equipment", subcategory: "ammo", weight: 0.1, value: 2, tags: ["weapon", "ammo"] });
addRecipe({ name: "Fabricar Flechas", category: "armas", station: "workbench", inputs: [{ item: genericPlank, qty: 1 }, { item: flint, qty: 1 }, { item: feather, qty: 1 }, { item: "animal_glue", qty: 1 } ], outputs: [{ item: arrow, qty: 5 }], time: 6, tier: 2 });

const musket = addItem({ id: "musket", name: "Mosquete", description: "Arma de fogo de cano longo carregada pela boca — progressão real de armas além do arco e flecha.", category: "equipment", subcategory: "weapon", weight: 5, value: 220, tags: ["weapon", "rare"] });
addRecipe({ name: "Montar Mosquete", category: "armas", station: "forge", tools: ["hammer"], inputs: [{ item: "iron_ingot", qty: 4 }, { item: genericPlank, qty: 2 }, { item: toolHandle, qty: 1 }], outputs: [{ item: musket, qty: 1 }], time: 35, tier: 4 });
const musketBall = addItem({ id: "musket_ball", name: "Bala de Mosquete", description: "Esfera de metal fundida com pólvora negra, munição consumível de mosquetes.", category: "equipment", subcategory: "ammo", weight: 0.1, value: 4, tags: ["weapon", "ammo"] });
addRecipe({ name: "Fundir Bala de Mosquete", category: "armas", station: "forge", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: "iron_ingot", qty: 1 }, { item: gunpowder, qty: 1 }], outputs: [{ item: musketBall, qty: 5 }], time: 12, tier: 4 });

const fishingRod = addItem({ id: "fishing_rod", name: "Vara de Pesca", description: "Vara flexível com linha e anzol, melhora a coleta de peixes.", category: "tool", subcategory: "hand_tool", weight: 1, value: 20, tags: ["tool"], tool: { maxDurability: 80, tier: 1 } });
addRecipe({ name: "Montar Vara de Pesca", category: "ferramentas", station: "workbench", inputs: [{ item: genericPlank, qty: 2 }, { item: thread, qty: 2 }, { item: nail, qty: 1 }], outputs: [{ item: fishingRod, qty: 1 }], time: 10, tier: 2 });

const clothPants = addItem({ id: "cloth_pants", name: "Calça de Tecido", description: "Calça simples costurada em tecido resistente.", category: "equipment", subcategory: "clothing", weight: 1, value: 18, tags: ["equipment", "clothing"] });
addRecipe({ name: "Costurar Calça", category: "textil", station: "workbench", inputs: [{ item: cloth, qty: 3 }], outputs: [{ item: clothPants, qty: 1 }], time: 12, tier: 2 });
const clothHat = addItem({ id: "cloth_hat", name: "Chapéu de Tecido", description: "Chapéu leve que protege do sol.", category: "equipment", subcategory: "clothing", weight: 0.3, value: 10, tags: ["equipment", "clothing"] });
addRecipe({ name: "Costurar Chapéu", category: "textil", station: "workbench", inputs: [{ item: cloth, qty: 2 }], outputs: [{ item: clothHat, qty: 1 }], time: 8, tier: 2 });
const leatherGloves = addItem({ id: "leather_gloves", name: "Luvas de Couro", description: "Luvas reforçadas que protegem as mãos durante o trabalho pesado.", category: "equipment", subcategory: "armor", weight: 0.5, value: 22, tags: ["equipment"] });
addRecipe({ name: "Costurar Luvas de Couro", category: "couro", station: "workbench", inputs: [{ item: leather, qty: 2 }, { item: leatherStrap, qty: 1 }], outputs: [{ item: leatherGloves, qty: 1 }], time: 10, tier: 2 });

const stoneWall = addItem({ id: "stone_wall", name: "Parede de Pedra", description: "Parede robusta de tijolos de pedra.", category: "building_part", subcategory: "stone", weight: 30, value: 25, tags: ["building", "stone"] });
addRecipe({ name: "Construir Parede de Pedra", category: "construcao", station: "workbench", tools: ["hammer"], inputs: [{ item: stoneBrick, qty: 8 }], outputs: [{ item: stoneWall, qty: 1 }], time: 18, tier: 2 });
const stoneFloor = addItem({ id: "stone_floor", name: "Piso de Pedra", description: "Piso resistente de tijolos de pedra.", category: "building_part", subcategory: "stone", weight: 30, value: 25, tags: ["building", "stone"] });
addRecipe({ name: "Construir Piso de Pedra", category: "construcao", station: "workbench", tools: ["hammer"], inputs: [{ item: stoneBrick, qty: 8 }], outputs: [{ item: stoneFloor, qty: 1 }], time: 18, tier: 2 });
const brickWall = addItem({ id: "brick_wall", name: "Parede de Tijolo", description: "Parede de tijolos cozidos, resistente ao fogo.", category: "building_part", subcategory: "brick", weight: 28, value: 22, tags: ["building"] });
addRecipe({ name: "Construir Parede de Tijolo", category: "construcao", station: "workbench", tools: ["hammer"], inputs: [{ item: brick, qty: 10 }], outputs: [{ item: brickWall, qty: 1 }], time: 18, tier: 2 });

const stoneHouse = addItem({ id: "stone_house", name: "Casa de Pedra", description: "Construção durável de pedra, mais resistente que a casa de madeira.", category: "building", subcategory: "structure", weight: 400, value: 600, tags: ["building", "endgame"] });
addRecipe({ name: "Construir Casa de Pedra", category: "construcao", station: "workbench", tools: ["hammer"], inputs: [{ item: stoneWall, qty: 4 }, { item: stoneFloor, qty: 2 }, { item: woodRoofItem, qty: 2 } ], outputs: [{ item: stoneHouse, qty: 1 }], time: 60, tier: 3 });

const soup = addItem({ id: "soup", name: "Sopa de Legumes", description: "Sopa quente feita de vegetais e ervas.", category: "food", subcategory: "meal", weight: 1, value: 16, tags: ["food", "meal"] });
addRecipe({ name: "Cozinhar Sopa", category: "alimentos", station: "kitchen_counter", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: vegetable, qty: 2 }, { item: water, qty: 2 }, { item: herb, qty: 1 } ], outputs: [{ item: soup, qty: 2 }], time: 12, tier: 2 });
const cake = addItem({ id: "cake", name: "Bolo", description: "Bolo doce assado com farinha, açúcar, ovos e manteiga.", category: "food", subcategory: "baked", weight: 2, value: 35, tags: ["food", "meal", "advanced"] });
addRecipe({ name: "Assar Bolo", category: "alimentos", station: "oven", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: flour, qty: 2 }, { item: sugar, qty: 2 }, { item: egg, qty: 2 }, { item: butter, qty: 1 } ], outputs: [{ item: cake, qty: 1 }], time: 20, tier: 3 });
const cornBread = addItem({ id: "corn_bread", name: "Pão de Milho", description: "Pão denso feito de fubá de milho.", category: "food", subcategory: "baked", weight: 1, value: 14, tags: ["food", "cooked"] });
addRecipe({ name: "Assar Pão de Milho", category: "alimentos", station: "oven", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: "corn_harvest", qty: 3 }, { item: water, qty: 1 }, { item: salt, qty: 1 } ], outputs: [{ item: cornBread, qty: 1 }], time: 14, tier: 2 });

const woolCoat = addItem({ id: "wool_coat", name: "Casaco de Lã", description: "Casaco quente tecido em lã grossa.", category: "equipment", subcategory: "clothing", weight: 2, value: 45, tags: ["equipment", "clothing"] });
addRecipe({ name: "Costurar Casaco de Lã", category: "textil", station: "loom", inputs: [{ item: thread, qty: 6 }, { item: cloth, qty: 2 } ], outputs: [{ item: woolCoat, qty: 1 }], time: 20, tier: 3 });

const brassKnob = addItem({ id: "brass_knob", name: "Componente de Precisão", description: "Peça de bronze usinada com alta precisão, usada em mecanismos delicados.", category: "component", subcategory: "metal", weight: 0.5, value: 20, tags: ["metal", "component"] });
addRecipe({ name: "Usinar Componente de Precisão", category: "metalurgia", station: "anvil_station", tools: ["hammer"], inputs: [{ item: bronzeIngot, qty: 1 }], outputs: [{ item: brassKnob, qty: 2 }], time: 12, tier: 3 });
const clockwork = addItem({ id: "clockwork", name: "Mecanismo de Relojoaria", description: "Conjunto intrincado de engrenagens pequenas e componentes de precisão.", category: "machine_part", subcategory: "machine", weight: 1, value: 80, tags: ["machine", "component", "rare"] });
addRecipe({ name: "Montar Mecanismo de Relojoaria", category: "maquinas", station: "assembler", inputs: [{ item: brassKnob, qty: 3 }, { item: metalGear, qty: 2 }, { item: cutGem, qty: 1 } ], outputs: [{ item: clockwork, qty: 1 }], time: 35, tier: 5 });

// ---------------------------------------------------------------------------
// 12. ELETRÔNICA E MATERIAIS AVANÇADOS (tier 7)
// ---------------------------------------------------------------------------
const silicon = addItem({ id: "silicon", name: "Silício", description: "Silício purificado a partir da areia, base de toda a eletrônica.", category: "material", subcategory: "electronics", weight: 0.5, value: 20, tags: ["electronics"] });
addRecipe({ name: "Purificar Silício", category: "eletronica", station: "chemistry_lab", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: sand, qty: 3 }], outputs: [{ item: silicon, qty: 1 }], time: 18, tier: 7 });

const siliconWafer = addItem({ id: "silicon_wafer", name: "Wafer de Silício", description: "Fatia fina e ultra-pura de silício cristalizado, base de todo circuito eletrônico.", category: "material", subcategory: "electronics", weight: 0.1, value: 40, tags: ["electronics"] });
addRecipe({ name: "Fabricar Wafer de Silício", category: "eletronica", station: "advanced_foundry", inputs: [{ item: silicon, qty: 2 }], outputs: [{ item: siliconWafer, qty: 1 }], time: 25, tier: 7, energy: 1200 });

const titaniumPlate = addItem({ id: "titanium_plate", name: "Chapa de Titânio", description: "Chapa leve e extremamente resistente, usada em equipamentos de ponta.", category: "component", subcategory: "metal", weight: 1.5, value: 45, tags: ["metal", "component"] });
addRecipe({ name: "Martelar Chapa de Titânio", category: "eletronica", station: "advanced_foundry", tools: ["hammer"], inputs: [{ item: "titanium_ingot", qty: 1 }], outputs: [{ item: titaniumPlate, qty: 2 }], time: 18, tier: 7 });

const circuitBoard = addItem({ id: "circuit_board", name: "Placa de Circuito", description: "Placa que interliga componentes eletrônicos através de trilhas de cobre.", category: "component", subcategory: "electronics", weight: 0.2, value: 55, tags: ["electronics", "component"] });
addRecipe({ name: "Montar Placa de Circuito", category: "eletronica", station: "electronics_workshop", inputs: [{ item: siliconWafer, qty: 1 }, { item: "copper_ingot", qty: 1 }, { item: plastic, qty: 1 }], outputs: [{ item: circuitBoard, qty: 1 }], time: 20, tier: 7 });

const microchip = addItem({ id: "microchip", name: "Microchip", description: "Circuito integrado com contatos de ouro, processa informação em escala minúscula.", category: "component", subcategory: "electronics", weight: 0.05, value: 90, tags: ["electronics", "component"] });
addRecipe({ name: "Gravar Microchip", category: "eletronica", station: "electronics_workshop", inputs: [{ item: circuitBoard, qty: 2 }, { item: "gold_ingot", qty: 1 }], outputs: [{ item: microchip, qty: 1 }], time: 30, tier: 7 });

const processorUnit = addItem({ id: "processor_unit", name: "Unidade de Processamento", description: "Vários microchips combinados formam um processador completo.", category: "component", subcategory: "electronics", weight: 0.3, value: 220, tags: ["electronics", "component"] });
addRecipe({ name: "Montar Unidade de Processamento", category: "eletronica", station: "electronics_workshop", inputs: [{ item: microchip, qty: 4 }, { item: siliconWafer, qty: 2 }], outputs: [{ item: processorUnit, qty: 1 }], time: 40, tier: 7 });

const computer = addItem({ id: "computer", name: "Computador", description: "Máquina de processamento completa, com tela de vidro e chassi metálico.", category: "machine_part", subcategory: "electronics", weight: 5, value: 400, tags: ["electronics", "machine", "component"] });
addRecipe({ name: "Montar Computador", category: "eletronica", station: "electronics_workshop", inputs: [{ item: processorUnit, qty: 1 }, { item: metalPlate, qty: 2 }, { item: glass, qty: 2 }, { item: plastic, qty: 2 }], outputs: [{ item: computer, qty: 1 }], time: 45, tier: 7 });

// urânio segue um processo próprio (enriquecimento no reator, não fundição comum)
const uraniumOre = addItem({ id: "uranium_ore", name: "Minério de Urânio", description: "Rocha radioativa rara, matéria-prima de combustível nuclear.", category: "raw_material", subcategory: "ore", weight: 6, value: 60, tags: ["ore", "raw", "rare"] });
addGather({ item: uraniumOre, name: "Minério de Urânio", time: 12 });
const enrichedUranium = addItem({ id: "enriched_uranium", name: "Urânio Enriquecido", description: "Urânio processado e concentrado, denso em energia e perigoso de manusear.", category: "material", subcategory: "nuclear", weight: 3, value: 300, tags: ["nuclear", "rare"] });
addRecipe({ name: "Enriquecer Urânio", category: "eletronica", station: "reactor", inputs: [{ item: uraniumOre, qty: 4 }], outputs: [{ item: enrichedUranium, qty: 1 }], time: 60, tier: 9, energy: 5000 });
const uraniumFuelRod = addItem({ id: "uranium_fuel_rod", name: "Vareta de Combustível Nuclear", description: "Urânio enriquecido encapsulado em titânio, pronto para gerar energia com segurança.", category: "component", subcategory: "nuclear", weight: 4, value: 500, tags: ["nuclear", "rare", "component"] });
addRecipe({ name: "Encapsular Vareta de Combustível", category: "eletronica", station: "reactor", inputs: [{ item: enrichedUranium, qty: 2 }, { item: titaniumPlate, qty: 1 }], outputs: [{ item: uraniumFuelRod, qty: 1 }], time: 30, tier: 9 });

// ---------------------------------------------------------------------------
// 12.5 MECANISMOS REAIS — motor elétrico e motor de combustão como formas
// alternativas de montar "Motor", e peças de braço robótico baseadas na
// anatomia real de um robô industrial (controlador, atuadores, efetuador
// final, sensor). Isso dá mais de uma receita para os mesmos itens finais e
// aprofunda a cadeia sem quebrar nada que já dependia deles.
// ---------------------------------------------------------------------------
const bearing = addItem({ id: "bearing", name: "Rolamento", description: "Anel de esferas de aço que sustenta um eixo giratório reduzindo o atrito.", category: "component", subcategory: "metal", weight: 0.5, value: 25, tags: ["metal", "component"] });
addRecipe({ name: "Usinar Rolamento", category: "mecanica", station: "anvil_station", tools: ["hammer"], inputs: [{ item: steelIngot, qty: 1 }, { item: lubricant, qty: 1 }], outputs: [{ item: bearing, qty: 2 }], time: 15, tier: 6 });

const metalShaft = addItem({ id: "metal_shaft", name: "Eixo Metálico", description: "Haste torneada que transmite rotação entre as partes de uma máquina.", category: "component", subcategory: "metal", weight: 1, value: 20, tags: ["metal", "component"] });
addRecipe({ name: "Tornear Eixo Metálico", category: "mecanica", station: "anvil_station", tools: ["hammer"], inputs: [{ item: steelIngot, qty: 1 }], outputs: [{ item: metalShaft, qty: 2 }], time: 14, tier: 6 });

const shaftSeal = addItem({ id: "shaft_seal", name: "Retentor de Eixo", description: "Vedação flexível que impede vazamento de óleo onde o eixo gira.", category: "component", subcategory: "metal", weight: 0.1, value: 8, tags: ["component"] });
addRecipe({ name: "Cortar Retentor de Eixo", category: "mecanica", station: "workbench", inputs: [{ item: "vulcanized_rubber", qty: 1 }, { item: lubricant, qty: 1 }], outputs: [{ item: shaftSeal, qty: 3 }], time: 8, tier: 6 });

const statorCoil = addItem({ id: "stator_coil", name: "Bobina do Estator", description: "Fio de cobre enrolado sobre um núcleo fixo, gera o campo magnético do motor.", category: "component", subcategory: "electronics", weight: 1, value: 30, tags: ["electronics", "component"] });
addRecipe({ name: "Enrolar Bobina do Estator", category: "mecanica", station: "electronics_workshop", inputs: [{ item: wire, qty: 6 }, { item: "iron_ingot", qty: 1 }], outputs: [{ item: statorCoil, qty: 1 }], time: 16, tier: 6 });

const rotor = addItem({ id: "rotor", name: "Rotor", description: "Núcleo giratório que entrega o torque do motor ao eixo.", category: "component", subcategory: "metal", weight: 2, value: 35, tags: ["metal", "component"] });
addRecipe({ name: "Montar Rotor", category: "mecanica", station: "anvil_station", tools: ["hammer"], inputs: [{ item: steelIngot, qty: 1 }, { item: wire, qty: 3 }], outputs: [{ item: rotor, qty: 1 }], time: 16, tier: 6 });

addRecipe({
  name: "Montar Motor Elétrico",
  description: "Monta um motor a partir de rotor, estator, rolamentos e eixo — a anatomia real de um motor elétrico.",
  category: "mecanica",
  station: "electronics_workshop",
  tools: ["hammer"],
  inputs: [{ item: rotor, qty: 1 }, { item: statorCoil, qty: 1 }, { item: bearing, qty: 2 }, { item: metalShaft, qty: 1 }, { item: shaftSeal, qty: 1 }, { item: metalPlate, qty: 1 }],
  outputs: [{ item: engine, qty: 1 }],
  time: 35,
  tier: 6,
});

const piston = addItem({ id: "piston", name: "Pistão", description: "Êmbolo que desliza dentro do cilindro sob a pressão da combustão.", category: "component", subcategory: "metal", weight: 1, value: 22, tags: ["metal", "component"] });
addRecipe({ name: "Usinar Pistão", category: "mecanica", station: "forge", tools: ["hammer"], inputs: [{ item: steelIngot, qty: 1 }], outputs: [{ item: piston, qty: 2 }], time: 14, tier: 6 });

const engineCylinder = addItem({ id: "engine_cylinder", name: "Cilindro do Motor", description: "Tubo usinado onde o pistão se move para converter combustão em movimento.", category: "component", subcategory: "metal", weight: 3, value: 30, tags: ["metal", "component"] });
addRecipe({ name: "Usinar Cilindro do Motor", category: "mecanica", station: "forge", inputs: [{ item: steelIngot, qty: 2 }, { item: metalPlate, qty: 1 }], outputs: [{ item: engineCylinder, qty: 1 }], time: 18, tier: 6 });

const connectingRod = addItem({ id: "connecting_rod", name: "Biela", description: "Liga o pistão ao virabrequim, convertendo vaivém em rotação.", category: "component", subcategory: "metal", weight: 0.8, value: 20, tags: ["metal", "component"] });
addRecipe({ name: "Forjar Biela", category: "mecanica", station: "forge", tools: ["hammer"], inputs: [{ item: steelIngot, qty: 1 }], outputs: [{ item: connectingRod, qty: 2 }], time: 15, tier: 6 });

const crankshaft = addItem({ id: "crankshaft", name: "Virabrequim", description: "Eixo excêntrico que transforma o movimento dos pistões em rotação contínua.", category: "component", subcategory: "metal", weight: 4, value: 60, tags: ["metal", "component"] });
addRecipe({ name: "Usinar Virabrequim", category: "mecanica", station: "advanced_foundry", inputs: [{ item: steelIngot, qty: 3 }, { item: metalShaft, qty: 1 }], outputs: [{ item: crankshaft, qty: 1 }], time: 30, tier: 7 });

const engineValve = addItem({ id: "engine_valve", name: "Válvula do Motor", description: "Controla a entrada e saída de gases do cilindro no momento certo.", category: "component", subcategory: "metal", weight: 0.2, value: 10, tags: ["metal", "component"] });
addRecipe({ name: "Forjar Válvula do Motor", category: "mecanica", station: "forge", inputs: [{ item: steelIngot, qty: 1 }], outputs: [{ item: engineValve, qty: 4 }], time: 12, tier: 6 });

const sparkPlug = addItem({ id: "spark_plug", name: "Vela de Ignição", description: "Gera a centelha que inicia a combustão dentro do cilindro.", category: "component", subcategory: "electronics", weight: 0.1, value: 15, tags: ["electronics", "component"] });
addRecipe({ name: "Montar Vela de Ignição", category: "mecanica", station: "electronics_workshop", inputs: [{ item: silicon, qty: 1 }, { item: metalPlate, qty: 1 }], outputs: [{ item: sparkPlug, qty: 2 }], time: 12, tier: 6 });

addRecipe({
  name: "Montar Motor de Combustão",
  description: "Monta um motor a partir de pistões, cilindros, bielas, virabrequim, válvulas e velas — a anatomia real de um motor a combustão interna.",
  category: "mecanica",
  station: "assembler",
  tools: ["hammer"],
  inputs: [
    { item: piston, qty: 4 },
    { item: engineCylinder, qty: 4 },
    { item: connectingRod, qty: 4 },
    { item: crankshaft, qty: 1 },
    { item: engineValve, qty: 8 },
    { item: sparkPlug, qty: 4 },
    { item: bearing, qty: 2 },
  ],
  outputs: [{ item: engine, qty: 2 }],
  time: 60,
  tier: 7,
});

const actuator = addItem({ id: "actuator", name: "Atuador", description: "Motor compacto que aciona uma junta do braço robótico com precisão.", category: "component", subcategory: "automation", weight: 3, value: 90, tags: ["automation", "component"] });
addRecipe({ name: "Montar Atuador", category: "mecanica", station: "electronics_workshop", inputs: [{ item: rotor, qty: 1 }, { item: statorCoil, qty: 1 }, { item: bearing, qty: 1 }, { item: metalGear, qty: 1 }], outputs: [{ item: actuator, qty: 1 }], time: 22, tier: 7 });

const gripper = addItem({ id: "gripper", name: "Garra", description: "Efetuador final que se fecha sobre o objeto a ser manipulado.", category: "component", subcategory: "automation", weight: 1.5, value: 60, tags: ["automation", "component"] });
addRecipe({ name: "Montar Garra", category: "mecanica", station: "workbench", tools: ["hammer"], inputs: [{ item: metalPlate, qty: 2 }, { item: leatherStrap, qty: 2 }, { item: actuator, qty: 1 }], outputs: [{ item: gripper, qty: 1 }], time: 18, tier: 7 });

const motionSensor = addItem({ id: "motion_sensor", name: "Sensor de Movimento", description: "Detecta posição e presença, dando ao braço robótico retroalimentação sobre o que está manipulando.", category: "component", subcategory: "electronics", weight: 0.3, value: 70, tags: ["electronics", "component"] });
addRecipe({ name: "Montar Sensor de Movimento", category: "mecanica", station: "electronics_workshop", inputs: [{ item: microchip, qty: 1 }, { item: glass, qty: 1 }], outputs: [{ item: motionSensor, qty: 1 }], time: 18, tier: 7 });

addRecipe({
  name: "Montar Braço Robótico (Industrial)",
  description: "Monta o braço a partir das 5 partes reais de um robô industrial: controlador, atuadores (juntas), efetuador final e sensor.",
  category: "mecanica",
  station: "automation_lab",
  inputs: [{ item: actuator, qty: 3 }, { item: gripper, qty: 1 }, { item: motionSensor, qty: 1 }, { item: processorUnit, qty: 1 }],
  outputs: [{ item: "robotic_arm", qty: 1 }],
  time: 50,
  tier: 8,
});

// ---------------------------------------------------------------------------
// 13. ENERGIA E AUTOMAÇÃO (tier 8)
// ---------------------------------------------------------------------------
const battery = addItem({ id: "battery", name: "Bateria", description: "Armazena energia elétrica para uso em máquinas móveis e portáteis.", category: "component", subcategory: "electronics", weight: 2, value: 70, tags: ["electronics", "component"] });
addRecipe({ name: "Montar Bateria", category: "energia", station: "electronics_workshop", inputs: [{ item: "lithium_ingot", qty: 2 }, { item: plastic, qty: 1 }, { item: "copper_ingot", qty: 1 }], outputs: [{ item: battery, qty: 1 }], time: 22, tier: 7 });

const solarPanel = addItem({ id: "solar_panel", name: "Painel Solar", description: "Converte luz solar em eletricidade, sem consumir combustível.", category: "machine_part", subcategory: "energy", weight: 8, value: 180, tags: ["energy", "component"] });
addRecipe({ name: "Montar Painel Solar", category: "energia", station: "electronics_workshop", inputs: [{ item: siliconWafer, qty: 3 }, { item: glass, qty: 2 }, { item: "aluminum_ingot", qty: 2 }], outputs: [{ item: solarPanel, qty: 1 }], time: 35, tier: 8 });

const roboticArm = addItem({ id: "robotic_arm", name: "Braço Robótico", description: "Braço mecânico programável, capaz de repetir tarefas de produção sozinho.", category: "machine_part", subcategory: "automation", weight: 15, value: 350, tags: ["automation", "component"] });
addRecipe({ name: "Montar Braço Robótico", category: "automacao", station: "automation_lab", inputs: [{ item: metalGear, qty: 3 }, { item: processorUnit, qty: 1 }, { item: engine, qty: 1 }], outputs: [{ item: roboticArm, qty: 1 }], time: 45, tier: 8 });

const drone = addItem({ id: "drone", name: "Drone", description: "Veículo aéreo autônomo movido a bateria, usado para transporte e inspeção.", category: "machine", subcategory: "automation", weight: 6, value: 420, tags: ["automation", "rare"] });
addRecipe({ name: "Montar Drone", category: "automacao", station: "automation_lab", inputs: [{ item: roboticArm, qty: 1 }, { item: battery, qty: 2 }, { item: "aluminum_ingot", qty: 3 }, { item: processorUnit, qty: 1 }], outputs: [{ item: drone, qty: 1 }], time: 50, tier: 8 });

const productionCatalyst = addItem({
  id: "production_catalyst",
  name: "Catalisador de Produção",
  description: "Frasco de reagente instável que acelera temporariamente toda a linha de produção. Perde a potência depois de 3 usos.",
  category: "consumable",
  subcategory: "booster",
  weight: 0.5,
  value: 150,
  tags: ["consumable", "booster"],
  consumable: { charges: 3, effect: "queue_boost", boostAmount: 4, durationMs: 180000 },
});
addRecipe({ name: "Preparar Catalisador de Produção", category: "automacao", station: "automation_lab", inputs: [{ item: clockwork, qty: 1 }, { item: battery, qty: 1 }, { item: lubricant, qty: 2 }], outputs: [{ item: productionCatalyst, qty: 1 }], time: 30, tier: 8 });

const automationModule = addItem({
  id: "automation_module",
  name: "Módulo de Automação",
  description: "Programa uma rodada de produção inteira de uma vez. Se consome por completo depois de um único uso.",
  category: "consumable",
  subcategory: "automation",
  weight: 1,
  value: 200,
  tags: ["consumable", "automation"],
  consumable: { charges: 1, effect: "batch_craft", batchSize: 10 },
});
addRecipe({ name: "Programar Módulo de Automação", category: "automacao", station: "automation_lab", inputs: [{ item: roboticArm, qty: 1 }, { item: processorUnit, qty: 1 }, { item: wire, qty: 4 }], outputs: [{ item: automationModule, qty: 1 }], time: 35, tier: 8 });

const megaFactory = addItem({ id: "mega_factory", name: "Mega-Fábrica", description: "Upgrade definitivo da fábrica: braços robóticos e energia solar automatizam toda a produção.", category: "machine", subcategory: "endgame", weight: 200, value: 3000, tags: ["machine", "endgame", "rare", "automation"] });
addRecipe({ name: "Construir Mega-Fábrica", category: "automacao", station: "factory", inputs: [{ item: factoryItem, qty: 1 }, { item: roboticArm, qty: 4 }, { item: solarPanel, qty: 6 }, { item: computer, qty: 2 }], outputs: [{ item: megaFactory, qty: 1 }], time: 100, tier: 8 });

// ---------------------------------------------------------------------------
// 14. AEROESPACIAL (tier 9) — o ápice da engenharia do artesão
// ---------------------------------------------------------------------------
const rocketFuel = addItem({ id: "rocket_fuel", name: "Combustível de Foguete", description: "Mistura líquida de alta energia, refinada para propulsão aeroespacial.", category: "fuel", subcategory: "rocket_fuel", weight: 2, value: 150, tags: ["fuel", "rare"] });
addRecipe({ name: "Refinar Combustível de Foguete", category: "aeroespacial", station: "chemistry_lab", inputs: [{ item: refinedOil, qty: 3 }, { item: saltpeter, qty: 2 }, { item: "ammonium_nitrate", qty: 1 }], outputs: [{ item: rocketFuel, qty: 2 }], time: 40, tier: 8 });

const rocketEngine = addItem({ id: "rocket_engine", name: "Motor de Foguete", description: "Motor de altíssima performance, resistente a temperaturas extremas.", category: "machine_part", subcategory: "aerospace", weight: 40, value: 900, tags: ["aerospace", "rare", "component"] });
addRecipe({ name: "Montar Motor de Foguete", category: "aeroespacial", station: "launch_pad", inputs: [{ item: titaniumPlate, qty: 4 }, { item: steelIngot, qty: 4 }, { item: engine, qty: 1 }], outputs: [{ item: rocketEngine, qty: 1 }], time: 70, tier: 9 });

const satellite = addItem({ id: "satellite", name: "Satélite", description: "Satélite artificial completo, pronto para ser lançado em órbita.", category: "machine", subcategory: "aerospace", weight: 60, value: 2500, tags: ["aerospace", "rare", "endgame"] });
addRecipe({ name: "Montar Satélite", category: "aeroespacial", station: "launch_pad", fuel: [{ item: rocketFuel, qty: 2 }], inputs: [{ item: computer, qty: 2 }, { item: solarPanel, qty: 4 }, { item: "aluminum_ingot", qty: 6 }, { item: rocketEngine, qty: 1 }], outputs: [{ item: satellite, qty: 1 }], time: 90, tier: 9 });

const spaceStation = addItem({ id: "space_station", name: "Estação Espacial", description: "A obra-prima definitiva: uma estação orbital completa, feita à mão, peça por peça.", category: "trophy", subcategory: "endgame", weight: 500, value: 10000, tags: ["aerospace", "endgame", "rare", "trophy"] });
addRecipe({ name: "Montar Estação Espacial", category: "aeroespacial", station: "launch_pad", inputs: [{ item: satellite, qty: 2 }, { item: megaFactory, qty: 1 }, { item: roboticArm, qty: 6 }, { item: drone, qty: 4 }, { item: uraniumFuelRod, qty: 2 }], outputs: [{ item: spaceStation, qty: 1 }], time: 180, tier: 9 });

const legacyTrophy = addItem({ id: "legacy_trophy", name: "Legado do Artesão", description: "O reconhecimento definitivo: da primeira semente de trigo à conquista do espaço, uma vida inteira de ofício em um único artefato.", category: "trophy", subcategory: "endgame", weight: 10, value: 50000, tags: ["endgame", "rare", "trophy", "legendary"] });
addRecipe({ name: "Consagrar o Legado do Artesão", category: "aeroespacial", station: "launch_pad", inputs: [{ item: trophy, qty: 1 }, { item: spaceStation, qty: 1 }, { item: ancientRelic, qty: 1 }], outputs: [{ item: legacyTrophy, qty: 1 }], time: 300, tier: 10 });

// ---------------------------------------------------------------------------
// 15. CONJUNTOS DE ARMADURA COMPLETOS
// ---------------------------------------------------------------------------
const armorTiers = [
  { id: "leather", name: "Couro", material: leather, matQty: 3, station: "workbench", tools: [], tier: 2 },
  { id: "iron", name: "Ferro", material: "iron_ingot", matQty: 3, station: "forge", tools: ["hammer"], tier: 3 },
  { id: "steel", name: "Aço", material: "steel_ingot", matQty: 3, station: "forge", tools: ["hammer"], tier: 4 },
  { id: "titanium", name: "Titânio", material: "titanium_ingot", matQty: 3, station: "advanced_foundry", tools: ["hammer"], tier: 7 },
];
const armorPieces = [
  { id: "helmet", name: "Capacete", qtyMult: 0.6 },
  { id: "chestplate", name: "Peitoral", qtyMult: 1.2 },
  { id: "leggings", name: "Perneira", qtyMult: 1 },
];
for (const at of armorTiers) {
  for (const piece of armorPieces) {
    const itemId = `${at.id}_${piece.id}`;
    const created = addItem({
      id: itemId,
      name: `${piece.name} de ${at.name}`,
      description: `${piece.name} feito de ${at.name.toLowerCase()}, parte de um conjunto completo de proteção.`,
      category: "equipment",
      subcategory: "armor",
      weight: 3 * (at.tier),
      value: 20 * at.tier,
      tags: ["equipment", "armor"],
    });
    addRecipe({
      name: `Fabricar ${piece.name} de ${at.name}`,
      category: "armaduras",
      station: at.station,
      tools: at.tools,
      inputs: [{ item: at.material, qty: Math.max(1, Math.round(at.matQty * piece.qtyMult)) }, { item: leatherStrap, qty: 1 }],
      outputs: [{ item: created, qty: 1 }],
      time: 12 + at.tier * 4,
      tier: at.tier,
    });
  }
}

// ---------------------------------------------------------------------------
// 16. CONSTRUÇÃO DAS NOVAS ESTAÇÕES AVANÇADAS
// ---------------------------------------------------------------------------
const advancedStationBuilds = [
  { stationId: "advanced_foundry", name: "Fundição Avançada", inputs: [{ item: brick, qty: 30 }, { item: steelIngot, qty: 10 }, { item: "titanium_ingot", qty: 5 }], time: 90, tier: 7, buildStation: "blast_furnace" },
  { stationId: "electronics_workshop", name: "Oficina de Eletrônica", inputs: [{ item: glass, qty: 10 }, { item: wire, qty: 10 }, { item: steelIngot, qty: 8 }, { item: metalPlate, qty: 5 }], time: 80, tier: 7, buildStation: "assembler" },
  { stationId: "automation_lab", name: "Laboratório de Automação", inputs: [{ item: processorUnit, qty: 3 }, { item: metalGear, qty: 10 }, { item: steelIngot, qty: 10 }], time: 100, tier: 8, buildStation: "electronics_workshop" },
  { stationId: "reactor", name: "Reator", inputs: [{ item: titaniumPlate, qty: 10 }, { item: steelIngot, qty: 15 }, { item: brick, qty: 40 }], time: 150, tier: 9, buildStation: "advanced_foundry" },
  { stationId: "launch_pad", name: "Plataforma de Lançamento", inputs: [{ item: steelIngot, qty: 30 }, { item: titaniumPlate, qty: 15 }, { item: computer, qty: 3 }, { item: roboticArm, qty: 2 }], time: 200, tier: 9, buildStation: "automation_lab" },
];
for (const sb of advancedStationBuilds) registerStationBuild(sb);

// ---------------------------------------------------------------------------
// 17. QUÍMICA APLICADA — cadeias reais de produtos químicos (sabão, ácido
// sulfúrico, cimento/concreto, borracha vulcanizada, corante sintético, cola
// animal e aspirina), reaproveitando matérias-primas já existentes no jogo.
// ---------------------------------------------------------------------------
const limestone = addItem({ id: "limestone", name: "Calcário", description: "Rocha sedimentar rica em carbonato de cálcio, base do cimento.", category: "raw_material", subcategory: "stone", weight: 4, value: 2, tags: ["raw", "chemistry"] });
addGather({ item: limestone, name: "Calcário", time: 15 });

const woodAsh = addItem({ id: "wood_ash", name: "Cinza de Madeira", description: "Resíduo alcalino deixado pela queima de madeira, usado para extrair lixívia.", category: "raw_material", subcategory: "chemical", weight: 0.5, value: 1, tags: ["raw", "chemistry"] });
addRecipe({ name: "Recolher Cinzas da Fogueira", category: "quimica", station: "campfire", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [], outputs: [{ item: woodAsh, qty: 2 }], time: 10, tier: 1 });

const lye = addItem({ id: "lye", name: "Lixívia", description: "Solução alcalina extraída da lavagem de cinzas, essencial na fabricação de sabão.", category: "material", subcategory: "chemical", weight: 1, value: 5, tags: ["chemistry"] });
addRecipe({ name: "Extrair Lixívia", category: "quimica", station: "chemistry_lab", inputs: [{ item: woodAsh, qty: 3 }, { item: water, qty: 1 }], outputs: [{ item: lye, qty: 1 }], time: 12, tier: 2 });

const tallow = addItem({ id: "tallow", name: "Sebo", description: "Gordura animal derretida e purificada, matéria-prima de sabão e velas.", category: "material", subcategory: "chemical", weight: 1, value: 6, tags: ["chemistry"] });
addRecipe({ name: "Derreter Gordura Animal", category: "quimica", station: "campfire", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: "raw_fat", qty: 2 }], outputs: [{ item: tallow, qty: 1 }], time: 10, tier: 2 });

const soap = addItem({ id: "soap", name: "Sabão", description: "Sabão obtido pela saponificação de sebo com lixívia.", category: "consumable", subcategory: "hygiene", weight: 0.3, value: 10, tags: ["chemistry"] });
addRecipe({ name: "Saponificar Sabão", category: "quimica", station: "kitchen_counter", inputs: [{ item: lye, qty: 1 }, { item: tallow, qty: 1 }], outputs: [{ item: soap, qty: 2 }], time: 12, tier: 2 });

const sulfurDioxide = addItem({ id: "sulfur_dioxide", name: "Dióxido de Enxofre", description: "Gás obtido pela torrefação do enxofre, intermediário na produção de ácido sulfúrico.", category: "material", subcategory: "chemical", weight: 0.5, value: 4, tags: ["chemistry"] });
addRecipe({ name: "Torrar Enxofre", category: "quimica", station: "chemistry_lab", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: sulfur, qty: 2 }], outputs: [{ item: sulfurDioxide, qty: 2 }], time: 15, tier: 3 });

const sulfuricAcid = addItem({ id: "sulfuric_acid", name: "Ácido Sulfúrico", description: "Ácido industrial forte, obtido pelo processo de contato — base de fertilizantes, baterias e outras sínteses.", category: "material", subcategory: "chemical", weight: 1, value: 15, tags: ["chemistry"] });
addRecipe({ name: "Sintetizar Ácido Sulfúrico", category: "quimica", station: "chemistry_lab", inputs: [{ item: sulfurDioxide, qty: 2 }, { item: water, qty: 1 }], outputs: [{ item: sulfuricAcid, qty: 1 }], time: 18, tier: 3 });

const clinker = addItem({ id: "clinker", name: "Clínquer", description: "Calcário e argila calcinados em altíssima temperatura, base do cimento.", category: "material", subcategory: "chemical", weight: 3, value: 8, tags: ["chemistry", "building"] });
addRecipe({ name: "Calcinar Clínquer", category: "quimica", station: "furnace", fuel: [{ item: coal, qty: 1 }], inputs: [{ item: limestone, qty: 3 }, { item: clay, qty: 2 }], outputs: [{ item: clinker, qty: 1 }], time: 30, tier: 3 });

const cement = addItem({ id: "cement", name: "Cimento", description: "Clínquer moído até virar pó fino, o ligante da construção civil moderna.", category: "material", subcategory: "chemical", weight: 2, value: 10, tags: ["chemistry", "building"] });
addRecipe({ name: "Moer Cimento", category: "quimica", station: "stonecutter", inputs: [{ item: clinker, qty: 1 }], outputs: [{ item: cement, qty: 2 }], time: 15, tier: 3 });

const concrete = addItem({ id: "concrete", name: "Concreto", description: "Mistura de cimento, areia e água — material de construção resistente e barato.", category: "material", subcategory: "chemical", weight: 4, value: 14, tags: ["chemistry", "building"] });
addRecipe({ name: "Misturar Concreto", category: "quimica", station: "workbench", inputs: [{ item: cement, qty: 1 }, { item: sand, qty: 1 }, { item: gravel, qty: 1 }, { item: water, qty: 1 }], outputs: [{ item: concrete, qty: 2 }], time: 10, tier: 3 });
const concreteWall = addItem({ id: "concrete_wall", name: "Parede de Concreto", description: "Parede moderna de concreto armado, mais resistente que pedra ou tijolo.", category: "building_part", subcategory: "chemical", weight: 32, value: 30, tags: ["building"] });
addRecipe({ name: "Construir Parede de Concreto", category: "construcao", station: "workbench", tools: ["hammer"], inputs: [{ item: concrete, qty: 6 }], outputs: [{ item: concreteWall, qty: 1 }], time: 18, tier: 3 });

const vulcanizedRubber = addItem({ id: "vulcanized_rubber", name: "Borracha Vulcanizada", description: "Látex curado com enxofre sob calor, elástico e resistente — usado em vedações e mangueiras.", category: "material", subcategory: "chemical", weight: 0.5, value: 12, tags: ["chemistry", "component"] });
addRecipe({ name: "Vulcanizar Borracha", category: "quimica", station: "chemistry_lab", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: treeSap, qty: 2 }, { item: sulfur, qty: 1 }], outputs: [{ item: vulcanizedRubber, qty: 2 }], time: 15, tier: 3 });

const coalTar = addItem({ id: "coal_tar", name: "Alcatrão de Carvão", description: "Líquido escuro e viscoso destilado do carvão mineral, base de corantes sintéticos.", category: "material", subcategory: "chemical", weight: 1, value: 8, tags: ["chemistry"] });
addRecipe({ name: "Destilar Alcatrão de Carvão", category: "quimica", station: "chemistry_lab", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: coal, qty: 2 }], outputs: [{ item: coalTar, qty: 1 }], time: 20, tier: 3 });
const aniline = addItem({ id: "aniline", name: "Anilina", description: "Composto orgânico refinado do alcatrão de carvão, precursor de corantes sintéticos.", category: "material", subcategory: "chemical", weight: 0.5, value: 14, tags: ["chemistry"] });
addRecipe({ name: "Refinar Anilina", category: "quimica", station: "chemistry_lab", inputs: [{ item: coalTar, qty: 1 }], outputs: [{ item: aniline, qty: 1 }], time: 15, tier: 4 });
const syntheticDye = addItem({ id: "synthetic_dye", name: "Corante Sintético", description: "Corante vívido e estável, produzido a partir de anilina — muito mais consistente que pigmentos naturais.", category: "material", subcategory: "chemical", weight: 0.3, value: 18, tags: ["chemistry"] });
addRecipe({ name: "Sintetizar Corante", category: "quimica", station: "chemistry_lab", inputs: [{ item: aniline, qty: 1 }, { item: sulfuricAcid, qty: 1 }], outputs: [{ item: syntheticDye, qty: 2 }], time: 15, tier: 4 });
addRecipe({ name: "Tingir Tecido com Corante Sintético", category: "textil", station: "loom", inputs: [{ item: cloth, qty: 1 }, { item: syntheticDye, qty: 1 }], outputs: [{ item: dyedCloth, qty: 1 }], time: 8, tier: 4 });

const animalGlue = addItem({ id: "animal_glue", name: "Cola Animal", description: "Cola obtida fervendo colágeno de pele em água — usada para colar penas e fixar peças.", category: "material", subcategory: "chemical", weight: 0.3, value: 6, tags: ["chemistry"] });
addRecipe({ name: "Ferver Colágeno de Pele", category: "quimica", station: "campfire", fuel: [{ item: charcoalGeneric, qty: 1 }], inputs: [{ item: hide, qty: 2 }, { item: water, qty: 1 }], outputs: [{ item: animalGlue, qty: 2 }], time: 20, tier: 2 });

const willowBark = addItem({ id: "willow_bark", name: "Casca de Salgueiro", description: "Casca rica em salicina, usada tradicionalmente para dor e febre.", category: "raw_material", subcategory: "herb", weight: 0.3, value: 3, tags: ["raw", "chemistry"] });
addGather({ item: willowBark, name: "Casca de Salgueiro", time: 12 });
const salicin = addItem({ id: "salicin", name: "Salicina", description: "Composto extraído da casca de salgueiro em água quente, precursor do ácido salicílico.", category: "material", subcategory: "chemical", weight: 0.2, value: 6, tags: ["chemistry"] });
addRecipe({ name: "Extrair Salicina", category: "quimica", station: "kitchen_counter", inputs: [{ item: willowBark, qty: 3 }, { item: water, qty: 1 }], outputs: [{ item: salicin, qty: 1 }], time: 15, tier: 2 });
const salicylicAcid = addItem({ id: "salicylic_acid", name: "Ácido Salicílico", description: "Salicina oxidada em laboratório, princípio ativo anti-inflamatório.", category: "material", subcategory: "chemical", weight: 0.2, value: 10, tags: ["chemistry"] });
addRecipe({ name: "Oxidar Ácido Salicílico", category: "quimica", station: "chemistry_lab", inputs: [{ item: salicin, qty: 1 }], outputs: [{ item: salicylicAcid, qty: 1 }], time: 15, tier: 3 });
const aspirin = addItem({ id: "aspirin", name: "Aspirina", description: "Ácido salicílico acetilado com auxílio de ácido, o analgésico sintético mais usado do mundo.", category: "consumable", subcategory: "medicine", weight: 0.1, value: 20, tags: ["medicine", "chemistry"] });
addRecipe({ name: "Sintetizar Aspirina", category: "medicina", station: "chemistry_lab", inputs: [{ item: salicylicAcid, qty: 1 }, { item: sulfuricAcid, qty: 1 }], outputs: [{ item: aspirin, qty: 3 }], time: 15, tier: 4 });

const medicalKit = addItem({ id: "medical_kit", name: "Kit Médico Completo", description: "Kit de primeiros socorros combinando antisséptico, bandagens, pomada e analgésico — como um kit médico de verdade.", category: "consumable", subcategory: "medicine", weight: 1, value: 60, tags: ["medicine", "rare"] });
addRecipe({ name: "Montar Kit Médico Completo", category: "medicina", station: "kitchen_counter", inputs: [{ item: soap, qty: 1 }, { item: bandage, qty: 2 }, { item: healingSalve, qty: 1 }, { item: aspirin, qty: 2 }], outputs: [{ item: medicalKit, qty: 1 }], time: 15, tier: 4 });

const ammoniumNitrate = addItem({ id: "ammonium_nitrate", name: "Nitrato de Amônio", description: "Sal nitrogenado concentrado, usado como fertilizante de alta eficiência (inspirado no processo Haber-Bosch).", category: "material", subcategory: "chemical", weight: 1, value: 16, tags: ["chemistry", "farming"] });
addRecipe({ name: "Sintetizar Nitrato de Amônio", category: "quimica", station: "chemistry_lab", inputs: [{ item: saltpeter, qty: 2 }, { item: sulfuricAcid, qty: 1 }], outputs: [{ item: ammoniumNitrate, qty: 2 }], time: 20, tier: 4 });

// ---------------------------------------------------------------------------
// EXPORTAÇÃO
// ---------------------------------------------------------------------------
writeFileSync(path.join(DATA_DIR, "items.json"), JSON.stringify(items, null, 2));
writeFileSync(path.join(DATA_DIR, "recipes.json"), JSON.stringify(recipes, null, 2));
writeFileSync(path.join(DATA_DIR, "stations.json"), JSON.stringify(stations, null, 2));

console.log(`Gerado: ${items.length} itens, ${recipes.length} receitas, ${stations.length} estações.`);
