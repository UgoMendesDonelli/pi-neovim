# pi-neovim

Pi extension: deep Neovim integration via socket-based msgpack-RPC.

Gives PI direct access to your Neovim instance — tree-sitter AST queries, LSP diagnostics, buffer manipulation, and all the power of a real editor's runtime. Not just file I/O: actual code intelligence.

## Why This Exists

PI's built-in tools (`read`, `bash`, `write`) treat your codebase as plain text. They can grep, cat, and sed — but they can't _understand_ your code the way your editor does.

**pi-neovim bridges that gap.** It connects PI to the same Neovim instance you're already using, giving the LLM access to:

- **Tree-sitter ASTs** — query functions, classes, imports, call graphs with structural precision
- **LSP diagnostics** — read errors, warnings, and hints from the language server
- **Buffer awareness** — PI sees what you see, including unsaved changes
- **User-visible editing** — open files in _your_ Neovim window, not some hidden buffer

## Use Cases

### 1. Refactoring with structural awareness

> "Find every function called `handleUser` across the project."

A grep would catch comments, strings, and false positives. With pi-neovim, PI runs a tree-sitter query through your Neovim — returning only actual function definitions and call sites. No noise.

### 2. Diagnose errors without leaving the editor

> "Why is this file failing? Show me the LSP diagnostics."

PI reads LSP diagnostics directly from Neovim. It sees the same red squigglies you see — and can explain or fix them using the full context of your project.

### 3. Navigate and analyze in the visible editor

> "Open the main router file so I can look at it, then trace the middleware chain."

PI opens files in _your_ Neovim window with `neovim_open`. You watch as it navigates, searches, and annotates — keeping you in the loop while the LLM does the heavy lifting.

### 4. Multi-file search-and-replace with Ex commands

> "Rename `UserProfile` to `AccountProfile` in all TypeScript files under `src/`."

PI uses `:vimgrep` and `:%s` through your Neovim — no external tools, no shell escaping quirks. Work with `.ts`, `.tsx`, `.css` in one operation.

### 5. Hot-switch between Neovim instances

> "I restarted Neovim — reconnect to the new instance."

`neovim_reconnect` disconnects from the old socket, scans for new ones, and reconnects. No restart, no loss of context.

## How It Works

```
┌──────────┐  msgpack-RPC   ┌───────────┐
│   PI     │ ◄────────────► │  Neovim   │
│ (LLM)    │  Unix socket   │  (yours)  │
└──────────┘                └───────────┘
```

PI talks to Neovim through the same msgpack-RPC protocol that Neovim plugins use. No middleware, no daemon — just a socket.

### Two connection modes

| Mode | How | When |
|---|---|---|
| **Socket** | Connect to `nvim --listen /tmp/pi-neovim.sock` | Your real, visible Neovim instance |
| **Embed** | Spawn `nvim --embed --headless` | Fallback when no socket is found |

Socket mode is recommended: PI works _inside_ your editor, you see every action.

## Installation

```bash
npm install pi-neovim
```

PI loads the extension automatically from the current project.

## Requirements

- **Neovim** ≥ 0.8
- **PI** (the extension is inert without PI)

## Setup

Start Neovim with a Unix socket:

```bash
nvim --listen /tmp/pi-neovim.sock
```

PI connects on session start. If no socket is found, it spawns a headless Neovim as fallback.

### Tools Exposed

| Tool | Description |
|---|---|
| `neovim_eval_lua` | Execute Lua code in Neovim (tree-sitter, LSP, vim.api, …) |
| `neovim_command` | Execute Ex commands (`:e`, `:%s/…`, `:vimgrep`, `:g/…`) |
| `neovim_open` | Open a file in the user's visible Neovim window |
| `neovim_reconnect` | Hot-switch to a different Neovim instance |

## Development

```bash
git clone git@github.com:UgoMendesDonelli/pi-neovim.git
cd pi-neovim
npm install
npm test        # 21 tests, node:test + tsx
```

## Structure

```
pi-neovim/
├── index.ts          # Entry point, lifecycle, reconnect
├── client.ts         # Socket/embed connection, EPIPE handling
├── tools.ts          # 4 tool definitions
├── setup-tests.js    # Mock setup for local tests (pretest)
├── client.test.ts    # 8 tests: EPIPE resilience, disconnect, connect
└── tools.test.ts     # 13 tests: registration, execution, error handling
```

## License

MIT — Ugo Mendes Donelli (UMD)
