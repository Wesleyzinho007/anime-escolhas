# Anime Escolhas — motor estático de histórias interativas (PT/EN)

HTML5 + CSS3 + JavaScript puro (ES Modules). Zero dependências, zero build.
As histórias são arquivos JSON em `stories/` e o motor (`js/`) só lê esses dados.

## Testar localmente

```bash
python -m http.server 8080
```

- Catálogo: http://localhost:8080/
- Demo PT com auditor: http://localhost:8080/pt/demo-sombras.html?validate=1
- Demo EN com auditor: http://localhost:8080/en/demo-shadows.html?validate=1

(É preciso um servidor local porque o navegador bloqueia `fetch` de JSON em `file://`.)

## Auditoria rápida

```bash
grep -rnE "innerHTML|outerHTML|insertAdjacentHTML" js/      # deve retornar vazio
python -m json.tool stories/pt/demo-sombras.json > /dev/null  # repita para cada JSON
```

## Deploy (Cloudflare Pages)

```bash
npx wrangler pages deploy . --project-name anime-escolhas --branch main
```

## Nova história

1. Crie `stories/<lang>/<id>.json` seguindo o contrato da demo.
2. Copie uma página de `pt/` ou `en/`, troque o texto editorial e o `data-story`.
3. Adicione a entrada em `stories/catalog.json` e abra com `?validate=1`.

> Ao ativar o AdSense, libere os domínios do Google no `Content-Security-Policy` de `_headers`.

## Motor v2: bloco `vitals` (opcional)

Histórias sem `vitals` funcionam como antes (HUD oculto, sem score). Com o bloco:

```json
"vitals": {
  "hp": { "label": "HP", "initial": 100, "max": 100, "critical": 30 },
  "resource": { "label": "Mana", "initial": 40, "max": 100 },
  "mitigation": { "attr": "estrategia", "factor": 6 },
  "deathEnding": "morte_ultimo_folego"
}
```

Cada escolha pode ter `"vitals": { "damage", "heal", "cost", "gain", "sacrificeMax" }` e `"requires": { "critical": true }`.

- **Ordem fixa:** paga `cost` → `gain` → `sacrificeMax` (reduz o HP máximo, nunca abaixo de 1) → `heal` → `damage`.
- **Mitigação:** bloqueia `atributo × factor` de dano, no máximo 60% do golpe.
- **HP 0:** força o final `deathEnding` (precisa ser do tipo `death`).
- **Limiar crítico:** HP ≤ `critical` libera escolhas com `requires.critical`.
- **Score:** atributos×100 + HP×10 + recurso×5 + memórias×150 + rota desbloqueada 300 + passou pelo crítico 1000 + raridade (Raro 1500, Secreto 3000). Morte: cenas×100 + memórias×50.

## Motor v2.5: Janela do Sistema, timer e escolhas em 2 camadas (opcional)

Tudo abaixo é opcional; histórias antigas (só com `"text"`) continuam iguais.

**Escolha:**

```json
{
  "title": "Arrancar a passagem",
  "subtitle": "Arrastar o ferido até o altar",
  "badge": "Frieza",
  "feedback": "Ele implora sem som. **A tigela se enche sozinha.**",
  "isTimeoutFallback": true,
  "showWhenLocked": false
}
```

- `title` / `subtitle` / `badge`: botão em 2 camadas (verbo em caixa alta + detalhe + selo).
- `feedback`: 1 linha de impacto mostrada como `[SISTEMA]` no topo da próxima tela.
- `showWhenLocked` (exige `requires`): a escolha aparece trancada com 🔒 e o motivo, sem ser clicável.
- `isTimeoutFallback` (no máximo 1 por cena, sem `requires`): escolha aplicada quando o tempo acaba.

**Cena:** `"highTension": true` deixa o timer mais curto. `"timer": false` desliga o timer da cena.

**Timer (só histórias com `vitals`):** a fórmula mudou na v3.0 (veja abaixo). O timer pausa com a aba oculta e fica vermelho com radar nos últimos 5 s. Ao zerar, aplica `vitals.timeoutDamage` (padrão 15, sem mitigação) e segue pelo fallback. Se esse dano zerar o HP, vale a morte por colapso.

**Texto:** `**trecho**` vira destaque, renderizado só com `split` + `createTextNode` + `span.textContent`.

**Fontes:** Chakra Petch (600/700) e Inter ficam em `assets/fonts/`, sem CDN.

**CSP:** a única liberação externa é o Cloudflare Web Analytics (`static.cloudflareinsights.com` em `script-src` e `cloudflareinsights.com` em `connect-src`). Para ativar, ligue o Web Analytics do projeto no painel do Cloudflare Pages; ele injeta o script automaticamente.

## Motor v3.0: "Holographic Tactical HUD" (temas, holograma 3D, áudio v2)

**Tema visual:** campo opcional `"theme"` no JSON da história. O `<body>` recebe `data-theme`, e todas as cores (bordas, glow, barras, botões, colchetes e o card 9:16) vêm da paleta do tema. Sem o campo, vale `system`.

| `theme` | Acento | Acento 2 | Alerta | Secreto | Prefixo do HUD |
|---|---|---|---|---|---|
| `system` | `#38bdf8` | `#2563eb` | `#ff2a55` | `#fbbf24` | `[SISTEMA]` / `[SYSTEM]` |
| `curse` | `#a855f7` | `#f43f5e` | `#ff1744` | `#e879f9` | `[DOMÍNIO]` / `[DOMAIN]` |
| `shinobi` | `#f59e0b` | `#dc2626` | `#ef4444` | `#fde047` | `[MISSÃO]` / `[MISSION]` |
| `dossier` | `#cbd5e1` | `#60a5fa` | `#ef4444` | `#f59e0b` | `[DOSSIÊ]` / `[DOSSIER]` |

As paletas ficam em `css/main.css` (seção 1). O card lê as mesmas variáveis CSS, então existe uma única fonte de cores.

**Escolha de risco:** `"risk": "high"` pinta a barra lateral do botão com a cor de alerta. Rotas liberadas por `requires` ficam douradas. Escolhas `showWhenLocked` aparecem em cinza tracejado, com cadeado e o motivo.

**Timer v3:** conta só as palavras do corpo da cena (o texto dos botões não entra).
- Cena normal: `clamp(ceil(palavras / 3.6) + 5, 13, 19)`. Com 39–46 palavras por cena, os Atos I–III do Altar ficam entre 16 e 18 s.
- Cena `highTension`: `clamp(ceil(palavras / 3.0) + 3, 10, 13)`.
- Nos últimos 5 s o contador mostra décimos (`04.7s`) e o radar acelera nos últimos 2 s.

**Morte:** em qualquer final `"type": "death"`, a tela final e o card mostram `SINAL PERDIDO · 0 HP`, mesmo numa morte instantânea. O score continua sendo calculado com o estado real.

**Áudio v2 (`js/fx.js`):** `boot`, `click`, `unlock`, `damage`, `heartbeat`, `tick`/`tickHi`, `death` e `ending`, sintetizados com filtros e passando por um `DynamicsCompressor` na saída master, para não distorcer.

**Interface:**
- HUD com barras segmentadas e rastro de dano.
- Pista de deltas abaixo do HUD, para os números nunca cobrirem os valores.
- Janela de vidro chanfrada flutuando em 3D, com micro-tilt ao toque e colchetes de mira.
- `.state-critical` com HP ≤ 35 (era 30 até a v3.1; ajustado na v3.1.1).
- A tela final sempre abre no topo.
- O cabeçalho da sessão mostra só logo, `← Catálogo` e o ícone de som.


## Motor v3.1: score com multiplicador, recorde e modo gravação

**Texto em blocos:** uma linha em branco (`\n\n`) no `text` da cena vira um parágrafo separado. As palavras não mudam, então o timer continua igual.

**Multiplicador de risco** (só histórias com `vitals`). Começa em `×1.0` e aparece colado ao PTS no HUD:
- escolha `"risk": "high"`: `+0.2`;
- pacto (`vitals.sacrificeMax > 0`): `+0.3`;
- rota do limiar crítico (`requires.critical`): `+0.3`;
- teto `×2.0`; escolha feita por tempo esgotado não soma.

**Score final** (`scoreBreakdown` em `js/engine.js`):
- vitória: `rawScore × (multiplicador + 0.25 se não houve mortes na sessão)`, onde `rawScore` = PTS + HP×10 + Mana×5 + bônus de raridade;
- morte: `rawScore` = PTS do HUD no momento da morte, e `finalScore = rawScore × 0.4` (penalidade de morte).
- No mesmo caminho, a run limpa (Rank S) sempre supera a run com morte prévia (Rank A).
- Na tela final o odômetro sempre gira de 0 até o score final.

**Recorde pessoal:** o melhor score de vitória fica no `localStorage` (`ase:best:<id da história>`). Ao superar o recorde, a tela final e o card mostram `★ NOVO RECORDE`.

**Modo gravação:** com `?rec=1` na URL, cada toque acende um anel neon no ponto exato (para vídeos). Sem o parâmetro, nada muda.

**Tela final:** linha explicando o Rank (S, A secreto com mortes, F), selo `✓ Todos os N finais descobertos` no lugar da dica de replay, botão `Copiar desafio` e nenhuma frase repetida na lista de decisões.
