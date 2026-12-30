# O Caminho do Artesão

Um simulador de economia e produção 100% focado em **crafting e cadeias produtivas**, rodando inteiramente no navegador com **HTML + CSS + JavaScript puro** (nenhum framework, nenhuma dependência de build).

O objetivo do jogador não é combate nem exploração: é coletar matéria-prima, descobrir como transformá-la em materiais cada vez mais sofisticados, e otimizar a produção — do trigo ao sanduíche completo, da pedra bruta à fábrica automatizada.

## Como jogar

Não há build step. Como o jogo carrega dados via `fetch()`, é preciso servir os arquivos por HTTP (abrir `index.html` direto do disco não funciona por causa de CORS em `file://`):

```bash
python3 -m http.server 8000
# depois abra http://localhost:8000/index.html
```

Qualquer servidor estático funciona (`npx serve`, `php -S`, etc).

### Abas do jogo

- **Coleta** — ações manuais sem estação nem ferramenta: é onde toda cadeia começa (madeira, pedra, minério, plantas, animais...).
- **Receitas** — todas as receitas de processamento, com filtro por categoria, estação, texto, "somente prontas para produzir" e **favoritas** (★ no card de cada receita; o filtro "Apenas favoritas" mostra só as marcadas — persiste no save).
- **Estações** — status de cada estação (construída ou não) e as receitas para construí-las.
- **Fila de Produção** — crafts em andamento, com barra de progresso, tempo restante e cancelamento.
- **Inventário** — tudo que você possui, agrupado por categoria.
- **Pesquisa** — o coração do sistema: busque qualquer item e veja **"Como criar este item"** (árvore recursiva de dependências, com todas as receitas alternativas) e **"Usado em"** (todas as receitas que consomem aquele item).
- **Registro** — histórico de eventos (crafts concluídos, ferramentas quebradas, etc), sem limite de tamanho: guarda do início ao fim da partida (some só ao começar um jogo novo, ou manualmente pelo botão "Limpar Registro").

## Arquitetura

```
index.html            shell da página, monta as abas
css/style.css         toda a interface (sem CSS framework)
data/
  items.json          todos os itens do jogo (352 no momento)
  recipes.json         todas as receitas (378 no momento)
  stations.json        todas as estações (28 no momento)
js/
  core/
    DataStore.js        carrega os JSON e constrói índices de busca (por output, por uso)
    GameState.js         inventário, estações construídas, durabilidade de ferramentas, receitas descobertas
    CraftingEngine.js    valida requisitos, consome insumos/combustível, mantém a fila de produção, desgasta ferramentas
    ProductionTree.js    monta a árvore recursiva "como criar" e a lista "usado em"
  ui/
    RecipeCard.js, GatherView.js, CraftingView.js, StationsView.js,
    QueueView.js, InventoryView.js, SearchView.js, ItemDetail.js, LogView.js, helpers.js
  main.js               bootstrap: liga dados + estado + motor + interface, loop de atualização
tools/
  generate_data.mjs     gerador de conteúdo usado para criar os JSON acima (ver seção de expansão)
```

**Princípio central: o motor nunca conhece receitas específicas.** Nenhum arquivo em `js/core` ou `js/ui` menciona "trigo", "farinha" ou "ferro" — tudo isso vive exclusivamente em `data/*.json`. Isso é o que permite adicionar milhares de itens sem tocar em uma linha de código do jogo.

### Modelo de dados

**Item** (`data/items.json`):
```json
{
  "id": "iron_ingot",
  "name": "Lingote de Ferro",
  "description": "Ferro resfriado e solidificado em barra, pronto para forjar.",
  "category": "material",
  "subcategory": "ingot",
  "weight": 3,
  "value": 18,
  "stackSize": 99,
  "tags": ["metal", "ingot"],
  "tool": null
}
```
Itens que são ferramentas (categoria `tool`) têm `tool: { "maxDurability": 120, "tier": 3 }`. Todo o resto (peso, valor, categoria) é livre para uso pela interface e por futuras mecânicas.

**Receita** (`data/recipes.json`):
```json
{
  "id": "metalurgia_63",
  "name": "Fundir Ferro",
  "description": "Funde minério de Ferro triturado no forno com carvão em alta temperatura.",
  "category": "metalurgia",
  "station": "furnace",
  "tools": [],
  "toolDurabilityCost": 1,
  "inputs": [{ "item": "crushed_iron_ore", "qty": 2 }],
  "outputs": [{ "item": "molten_iron", "qty": 1 }],
  "time": 20,
  "fuel": [{ "item": "charcoal", "qty": 2 }],
  "energy": 800,
  "tier": 3
}
```
- `station`: id de uma estação em `stations.json`, ou `"hand"` para ações que não exigem estação nenhuma.
- `tools`: lista de itens-ferramenta que precisam estar na posse do jogador (com durabilidade > 0) — são desgastados, não consumidos.
- `inputs` / `fuel`: consumidos do inventário ao **iniciar** o craft.
- `outputs`: entregues ao inventário quando o tempo (`time`, em segundos) se esgota.
- `energy`: campo livre (ex: temperatura necessária) — hoje é só informativo/exibido, pronto para virar um requisito real (ex: gerador precisa estar ligado) sem mudar o schema.

**Estação** (`data/stations.json`):
```json
{
  "id": "furnace",
  "name": "Forno de Fundição",
  "description": "Funde minérios em metal líquido.",
  "tier": 2,
  "parallelSlots": 1,
  "buildRecipe": "estacoes_165"
}
```
`parallelSlots` define quantos crafts simultâneos aquela estação aceita. `buildRecipe` aponta para a receita que produz o item que "destrava" a estação (ver `GameState.markStationBuilt`, chamado automaticamente quando uma receita de categoria `estacoes` é concluída).

### Como o motor decide o que pode ser craftado

`CraftingEngine.checkRequirements(recipeId)` verifica, nesta ordem: estação construída → slot livre na estação → ferramentas na posse (com durabilidade) → quantidade de insumos → quantidade de combustível. Se tudo passar, `startCraft` remove insumos/combustível na hora e agenda um `job` na fila; `tick(dtMs)` avança todos os jobs pelo tempo real decorrido e, ao concluir, entrega os outputs, desgasta as ferramentas e — se a receita produzir uma estação — marca a estação como construída. Não há controle de velocidade na interface: o tempo de produção sempre passa em tempo real (1:1).

## Conteúdo atual

- **352 itens**, **378 receitas**, **28 estações**
- Cadeias completas de: madeira (5 tipos → tábua/lenha/carvão/papel/resina/alcatrão/móveis/construções), pedra/argila/vidro/minerais, **10 metais** + 2 ligas (bronze, aço) + urânio (cadeia própria de enriquecimento), agricultura (9 culturas com plantio→colheita→processamento, incluindo café/cacau/arroz), pecuária (6 animais → carne/leite/lã/couro/ovos/penas/crina/mohair), têxteis (incluindo cashmere de luxo), química/combustíveis fósseis, ferramentas em progressão pedra→ferro→aço, conjuntos completos de armadura (capacete/peitoral/perneira/botas em couro/ferro/aço/titânio), máquinas com peças reais (motor elétrico, braço robótico industrial, bomba de engrenagens, motor de combustão) e uma "fábrica" de fim de jogo, itens raros (gemas, joias, relíquia ancestral, troféu) — e três tiers de tecnologia de ponta além disso:
  - **Tier 7 — Eletrônica**: silício → wafer → placa de circuito → microchip → processador → computador.
  - **Tier 8 — Energia e Automação**: bateria, painel solar, braço robótico, drone, mega-fábrica.
  - **Tier 9-10 — Aeroespacial**: combustível de foguete, motor de foguete, satélite, estação espacial, e o troféu final **"Legado do Artesão"**.
- **Seleção artificial de raças**: cada um dos 6 animais genéricos pode ser selecionado geneticamente em duas raças reais especializadas — vaca leiteira Holstein vs. vaca de corte Angus (carne marmorizada), ovelha Merino (lã fina) vs. Suffolk (carne), galinha Leghorn (postura) vs. Cornish Cross (corte), cabra Saanen (leite) vs. Angorá (mohair) e porco Yorkshire (magro) vs. Mangalitsa (gordura, usada na cadeia de sabão) — cada raça produz mais (ou algo diferente) do recurso correspondente que o animal genérico.
- **Química aplicada**: cadeias reais de produtos químicos multi-etapa — sabão (cinza→lixívia + gordura→sebo, saponificação), ácido sulfúrico (enxofre→SO₂→ácido, processo de contato), cimento/concreto (calcário+argila→clínquer→cimento→concreto), borracha vulcanizada (seiva+enxofre, usada agora no retentor de eixo real), corante sintético (carvão→alcatrão→anilina→corante, usado para tingir tecido), cola animal (colágeno de pele, agora usada para colar flechas), aspirina (casca de salgueiro→salicina→ácido salicílico→aspirina) e nitrato de amônio (inspirado no processo Haber-Bosch).
- **Consumíveis especiais**: o **Catalisador de Produção** (tier 8, 3 usos) aumenta temporariamente o limite de fila de todas as estações; o **Módulo de Automação** (tier 8, 1 uso) e o **Kit de Automação Improvisado** (tier 1, craftável só à mão nos primeiros minutos, 1 uso) programam um lote inteiro de uma receita de uma vez, resolvendo recursivamente qualquer insumo faltante a partir do que já está no inventário — o Kit resolve só até 2 níveis de dependência, o Módulo completo não tem limite. Os jobs desses planos são os únicos do jogo isentos do limite de 6 tarefas por fila. Já o **Coletor Automático Simples** (tier 1, craftável só à mão, 1 uso) agenda 20 coletas manuais (categoria "Coleta") sozinho, sem precisar clicar — mas cada coleta demora 50x mais que fazer à mão, e os jobs dele respeitam o limite normal de fila (não são isentos).
- **Todo item do jogo foi validado programaticamente**: existe pelo menos uma receita que o produz, e todos os itens são alcançáveis partindo do zero (só com a estação "mãos") sem nenhuma dependência circular — checado por um simulador de ponto fixo (rode o snippet de validação descrito abaixo se for mexer nos dados).
- **Nenhum material fica sem uso**: uma segunda varredura (checando todo `material`/`raw_material`/`fuel` contra todos os `inputs`/`fuel`/`tools` de todas as receitas) fechou os últimos becos sem saída — mosquete + bala de mosquete (pólvora), kit médico completo (sabão + bandagem + pomada + aspirina), estante de livros (livro), colar de moedas (moeda de cuproníquel) — restando só bens finais por natureza (jóias, troféus, o próprio kit médico) sem necessidade de consumidor adicional.

### Validando os dados depois de editar

Depois de editar `data/*.json` (ou o gerador), vale checar que nada ficou quebrado:

```bash
node -e "
const items = require('./data/items.json');
const recipes = require('./data/recipes.json');
const stations = require('./data/stations.json');
const itemIds = new Set(items.map(i=>i.id));
const stationIds = new Set(stations.map(s=>s.id));
let errs = [];
for (const r of recipes) {
  if (!stationIds.has(r.station)) errs.push('receita '+r.id+' usa estação inexistente '+r.station);
  for (const i of [...r.inputs, ...r.fuel]) if (!itemIds.has(i.item)) errs.push('receita '+r.id+' referencia item inexistente '+i.item);
  for (const o of r.outputs) if (!itemIds.has(o.item)) errs.push('receita '+r.id+' produz item inexistente '+o.item);
  for (const t of r.tools) if (!itemIds.has(t)) errs.push('receita '+r.id+' exige ferramenta inexistente '+t);
}
console.log(errs.length ? errs.join('\n') : 'OK: nenhuma referência quebrada');
"
```

## Como adicionar milhares de itens sem tocar no código do jogo

O motor (`js/core/*.js`) e a interface (`js/ui/*.js`) não têm **nenhuma** referência a um item ou receita específica — tudo é lido dinamicamente de `data/*.json`. Isso significa que expandir o jogo é 100% um trabalho de dados:

1. **Adicione itens em `data/items.json`**: cada entrada só precisa de um `id` único e dos campos do schema acima. Não há limite de quantidade — a interface pagina/filtra automaticamente.
2. **Adicione receitas em `data/recipes.json`**: qualquer receita nova aparece automaticamente na aba Receitas (ou em Coleta, se `category` for `"coleta"`), entra nos índices de busca (`recipesByOutput`/`recipesByUsage`) e passa a aparecer na árvore "Como criar" e na lista "Usado em" de qualquer item envolvido — sem nenhuma mudança de código.
3. **Novas estações** vão em `data/stations.json`; se a estação precisa ser construída pelo jogador, crie também a receita correspondente (categoria `"estacoes"`) e aponte `buildRecipe` para o `id` dela.
4. **Rode a validação acima** para garantir que não introduziu referências quebradas ou (via o simulador de ponto fixo) dependências circulares.

Para gerar centenas/milhares de itens de forma consistente (em vez de escrever cada um à mão), use `tools/generate_data.mjs` como modelo: é um script Node que constrói `items.json`/`recipes.json`/`stations.json` programaticamente, com helpers como `addItem`, `addRecipe`, `addGather` e loops que criam cadeias paralelas inteiras (por exemplo, os 3 tipos de madeira ou os 5 minérios foram gerados por um único loop cada). Para expandir:

- Copie o padrão de um loop existente (ex: o loop de `ores` ou `crops`) e troque a lista de entrada — cada novo elemento da lista gera automaticamente item + receita de coleta + toda a cadeia de processamento associada.
- Ou escreva um gerador novo em `tools/` que **importe** os arrays existentes (leia os JSON atuais, em vez de recriá-los do zero) e faça `push` de itens/receitas adicionais antes de re-salvar — assim dá para expandir incrementalmente sem regenerar o mundo inteiro a cada vez.
- Qualquer um dos dois caminhos termina sempre do mesmo jeito: escrever novos objetos em `items.json` / `recipes.json` seguindo o schema. O motor do jogo não precisa saber que eles existem — ele só itera sobre os arrays que carregou.

Esse desenho é o que torna o projeto **escalável para expansão infinita**: adicionar o item de número 5.000 exige exatamente o mesmo tipo de edição que adicionar o item de número 10.

**IDs de receita são estáveis, derivados do nome** (`slugify(categoria + nome)`), não de um contador sequencial de inserção. Isso importa porque o save do jogador guarda `recipeId` direto (jobs na fila, plano do Módulo de Automação): com um contador global, inserir conteúdo no meio do arquivo reatribuiria o ID de toda receita seguinte, corrompendo silenciosamente saves antigos (o job passaria a apontar pra outra receita, ou sumiria ao carregar). Com o slug do nome, o ID de uma receita só muda se o nome dela mudar — regenerar os dados depois de adicionar conteúdo em qualquer ponto do arquivo é seguro.

## Save, fila de produção e tempo offline

- **Autosave** no `localStorage` a cada mudança e a cada 5s (mais ao fechar a aba). Aba **Salvar**: baixar o save (.json), copiar como base64, colar+carregar de volta, e ver quantos bytes/KB o save atual está ocupando no navegador (`SaveManager.getSavedSizeBytes()`).
- O **Registro** (`state.log`) não tem limite de tamanho — guarda todo o histórico da partida, inclusive no save. Cada craft gera ~150 bytes de log (início + conclusão); numa sessão de 1.000 crafts isso já são ~150KB no save. Numa sessão muito longa isso cresce o tamanho do save; acompanhe pelo indicador de espaço ocupado na aba Salvar caso chegue perto do limite do `localStorage` do navegador (tipicamente alguns MB), e use o botão **"Limpar Registro"** na aba Registro se quiser zerar o histórico sem perder progresso nenhum (inventário, receitas, favoritas e fila ficam intactos).
- Cada estação processa **1 tarefa por vez** (sempre sequencial), com fila de até **6 tarefas** (1 ativa + 5 esperando) por estação.
- Ao recarregar, o jogo credita produção com base no tempo real que passou desde o último save, e mostra um resumo em modal do que foi concluído automaticamente. `tick()` (tempo real) e `fastForwardOffline()` (catch-up) compartilham o mesmo núcleo (`_advanceClock`), que avança sempre até o próximo evento (a tarefa que termina primeiro) em vez de num salto só — isso encadeia corretamente tanto pela fila local quanto pelo plano de automação pendente (Módulo de Automação / Coletor Automático), então nenhum tempo "sobra jogado fora": um dt gigante (aba congelada em segundo plano no celular e que volta, ou tempo offline entre sessões) credita quantas tarefas realmente couberem, não só 1 por estação.
- O loop principal (`js/main.js`) usa `setInterval` com `Date.now()`, não `requestAnimationFrame`: a maioria dos navegadores pausa o rAF por completo quando a aba vai para segundo plano, o que travaria toda a produção assim que o jogador trocasse de aba. Com `setInterval` a fila continua avançando em segundo plano (só com frequência reduzida pelo navegador).
- **Notificação do navegador ao concluir uma receita**: toggle na aba **Fila** (`NotificationManager.js`), pede permissão do navegador só quando ligado. Dispara apenas se a aba não estiver em foco no momento da conclusão (se o jogador está olhando, a UI já mostra) e nunca durante o catch-up de produção offline ao carregar o save (senão todo login geraria uma enxurrada de notificações de uma vez). **Limitação conhecida em mobile**: navegadores em celular (especialmente Firefox para Android) costumam congelar a execução de JS de abas em segundo plano pra economizar bateria — o motor só avança quando a aba volta a rodar, então a notificação chega no instante em que o jogador reabre a aba, não necessariamente enquanto ele está fora dela. Isso é só sobre *quando* a notificação chega: o progresso em si não se perde — ao voltar, `_advanceClock` credita corretamente todas as tarefas que o tempo congelado permitiria completar (encadeando pela fila), não só uma. Resolver a questão da notificação chegar antes exigiria Web Push (Service Worker + servidor), fora do escopo deste projeto 100% estático/sem backend.

## Limitações conhecidas (propositalmente simples)

- Estações não têm posição no mundo nem limite de construção — "construir" uma estação apenas destrava a categoria de receitas associada.
- `energy` (temperatura) é informativo; ainda não bloqueia crafts por si só — é o gancho natural para uma futura mecânica de geração/consumo de energia entre máquinas.

Essas simplificações foram escolhidas deliberadamente para priorizar **profundidade da árvore de crafting** sobre gráficos ou sistemas paralelos, conforme o objetivo do projeto.
