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

**Timer (só histórias com `vitals`):** `min(28, max(12, ceil(palavras / 2.2) + buffer))`. As palavras contam o texto da cena e as opções visíveis. O buffer é 6, ou 4 em `highTension`. O timer pausa com a aba oculta e fica vermelho com tique-taque nos últimos 5 s. Ao zerar, aplica `vitals.timeoutDamage` (padrão 15, sem mitigação) e segue pelo fallback. Se esse dano zerar o HP, vale a morte por colapso.

**Texto:** `**trecho**` vira destaque, renderizado só com `split` + `createTextNode` + `span.textContent`.

**Fontes:** Chakra Petch (600/700) e Inter ficam em `assets/fonts/`, sem CDN.

**CSP:** a única liberação externa é o Cloudflare Web Analytics (`static.cloudflareinsights.com` em `script-src` e `cloudflareinsights.com` em `connect-src`). Para ativar, ligue o Web Analytics do projeto no painel do Cloudflare Pages; ele injeta o script automaticamente.
