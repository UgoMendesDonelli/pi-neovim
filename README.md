# pi-neovim

Pi extension: integrazione Neovim via socket msgpack-RPC.

Espone 4 tool a PI: esecuzione Lua, comandi Ex, apertura file nel Neovim visibile, e riconnessione a caldo.

## Installazione

```bash
npm install pi-neovim
```

PI carica automaticamente l'estensione dal progetto corrente.

## Requisiti

- **Neovim** ≥ 0.8 installato sul sistema
- **PI** (Primal Intelligence) — l'estensione è inerte senza PI

## Uso

Avvia Neovim con un socket Unix:

```bash
nvim --listen /tmp/pi-neovim.sock
```

PI si connette automaticamente. Se il socket non esiste, spawna un Neovim headless in background.

### Tool esposti

| Tool | Descrizione |
|---|---|
| `neovim_eval_lua` | Esegue codice Lua in Neovim (tree-sitter, LSP, vim.api, ...) |
| `neovim_command` | Esegue comandi Ex (`:e`, `:%s/...`, `:vimgrep`, `:g/...`) |
| `neovim_open` | Apre un file nel Neovim visibile dell'utente |
| `neovim_reconnect` | Riconnessione a caldo (es. dopo aver avviato `nvim --listen`) |

## Sviluppo

```bash
git clone <repo>
cd pi-neovim
npm install
npm test        # 21 test, node:test + tsx
```

I test usano mock per `@earendil-works/pi-coding-agent` e `typebox` (forniti da PI runtime, non inclusi come dipendenze).

## Struttura

```
pi-neovim/
├── index.ts          # Entry point, lifecycle, reconnect
├── client.ts         # Connessione socket/embed, EPIPE handling
├── tools.ts          # 4 tool (eval_lua, command, open, reconnect)
├── setup-tests.js    # Mock setup per test locali (pretest)
├── client.test.ts    # 8 test: EPIPE resilience, disconnect, connect
├── tools.test.ts     # 13 test: registrazione, esecuzione, errori
└── package.json
```

## Licenza

MIT — Ugo Mendes Donelli (UMD)
