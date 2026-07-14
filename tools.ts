/**
 * Tool definitions for pi-neovim extension.
 *
 * Three tools that expose Neovim's unique capabilities to the LLM:
 * 1. neovim_eval_lua — execute arbitrary Lua (tree-sitter, LSP, vim.api, ...)
 * 2. neovim_command  — execute Ex commands (:e, :%s/..., :g/pattern/d, ...)
 * 3. neovim_open     — open a file in the user's visible Neovim
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import type { NvimConnection } from "./client.js";

/**
 * Register all Neovim tools. getNvim is a lazy accessor for the connection.
 */
export function registerTools(
  pi: ExtensionAPI,
  getNvim: () => NvimConnection | null,
  reconnect: () => Promise<string>
): void {
  // ═══════════════════════════════════════════════════════════════
  // neovim_eval_lua
  // ═══════════════════════════════════════════════════════════════
  pi.registerTool({
    name: "neovim_eval_lua",
    label: "Neovim Eval Lua",
    description:
      "Execute Lua code in Neovim and return the result. " +
      "Gives access to the FULL Neovim API: tree-sitter AST queries, " +
      "LSP diagnostics/references, buffer manipulation, vim.fn, vim.api, " +
      "and any Neovim built-in. The code MUST `return` a value to get it back. " +
      "Use this for refactoring, code analysis, AST inspection, project-wide searches, etc.",
    promptSnippet:
      "Execute Lua CODE in Neovim (tree-sitter, LSP, vim.api, ...)",
    promptGuidelines: [
      "Use neovim_eval_lua for tree-sitter queries, LSP diagnostics, buffer content, or any operation that requires Neovim's deep code understanding.",
      "The Lua code runs in Neovim's context. Key APIs: vim.api.nvim_buf_get_lines(0,0,-1,false) reads current buffer; vim.treesitter for AST; vim.diagnostic.get() for LSP errors; vim.fn.* for Vim functions.",
      "Always `return` a value from the Lua code, otherwise you'll get nil back.",
      "For complex multi-step operations, combine everything in a single Lua block returning the final result.",
    ],
    parameters: Type.Object({
      code: Type.String({
        description:
          "Lua code to execute. Must `return` a value to get results. " +
          "Example: 'return vim.api.nvim_buf_get_lines(0, 0, -1, false)' reads the current buffer.",
      }),
    }),
    async execute(_toolCallId, params) {
      const conn = getNvim();
      if (!conn) {
        return {
          content: [
            {
              type: "text",
              text: "Neovim is not connected. Ensure Neovim is running with --listen and the extension can reach it.",
            },
          ],
          details: {},
        };
      }
      try {
        const result = await conn.nvim.lua(params.code);
        // Format result for the LLM
        const text =
          result === null || result === undefined
            ? "nil"
            : typeof result === "string"
              ? result
              : JSON.stringify(result, null, 2);
        return {
          content: [{ type: "text", text }],
          details: { result },
        };
      } catch (e: any) {
        return {
          content: [{ type: "text", text: `Lua error: ${e.message}` }],
          details: { error: e.message },
        };
      }
    },
  });

  // ═══════════════════════════════════════════════════════════════
  // neovim_command
  // ═══════════════════════════════════════════════════════════════
  pi.registerTool({
    name: "neovim_command",
    label: "Neovim Command",
    description:
      "Execute an Ex command in Neovim. Examples: ':e file.txt' to open, " +
      "':w' to save, ':%s/old/new/g' for search-replace, " +
      "':g/pattern/d' to delete matching lines, " +
      "':vimgrep /pattern/ **/*.ts' to search across files.",
    promptSnippet: "Execute Ex command CMD in Neovim",
    promptGuidelines: [
      "Use neovim_command for file operations (:e, :w), search-replace (:%s/.../), multi-file search (:vimgrep, :grep), and buffer navigation.",
      "Combine with neovim_eval_lua: first use neovim_command to open/navigate files, then neovim_eval_lua to analyze them.",
    ],
    parameters: Type.Object({
      cmd: Type.String({
        description:
          'Ex command without the leading ":". E.g. "e file.ts", "w", "%s/foo/bar/g"',
      }),
    }),
    async execute(_toolCallId, params) {
      const conn = getNvim();
      if (!conn) {
        return {
          content: [
            {
              type: "text",
              text: "Neovim is not connected.",
            },
          ],
          details: {},
        };
      }
      try {
        const cmd = params.cmd.replace(/^:\s*/, "");
        // Use commandOutput to capture any output
        const output = await conn.nvim.commandOutput(cmd);
        return {
          content: [
            {
              type: "text",
              text: output || `Executed: :${cmd}`,
            },
          ],
          details: { cmd },
        };
      } catch (e: any) {
        return {
          content: [
            {
              type: "text",
              text: `Error: :${params.cmd}\n${e.message}`,
            },
          ],
          details: { error: e.message },
        };
      }
    },
  });

  // ═══════════════════════════════════════════════════════════════
  // neovim_reconnect
  // ═══════════════════════════════════════════════════════════════
  pi.registerTool({
    name: "neovim_reconnect",
    label: "Neovim Reconnect",
    description:
      "Disconnect from current Neovim and reconnect, scanning for " +
      "Unix sockets or falling back to headless embed. Use this " +
      "after starting a new Neovim instance with --listen.",
    promptSnippet: "Reconnect to Neovim (hot-switch instance)",
    promptGuidelines: [
      "Use neovim_reconnect when the user has started a new Neovim instance with --listen and wants hot-switch.",
    ],
    parameters: Type.Object({}),
    async execute(_toolCallId, _params) {
      try {
        const msg = await reconnect();
        return {
          content: [{ type: "text", text: msg }],
          details: {},
        };
      } catch (e: any) {
        return {
          content: [
            {
              type: "text",
              text: `Reconnect failed: ${e.message}`,
            },
          ],
          details: { error: e.message },
        };
      }
    },
  });

  // ═══════════════════════════════════════════════════════════════
  // neovim_open
  // ═══════════════════════════════════════════════════════════════
  pi.registerTool({
    name: "neovim_open",
    label: "Neovim Open",
    description:
      "Open a file in the user's Neovim editor. The user sees the file " +
      "appear in their Neovim window immediately. Use this when the user " +
      "asks you to show or edit a file in their editor.",
    promptSnippet: "Open FILE in the user's Neovim editor",
    promptGuidelines: [
      "Use neovim_open when the user wants to see a file in their editor, or before analyzing it with neovim_eval_lua.",
    ],
    parameters: Type.Object({
      path: Type.String({
        description: "Absolute or relative file path to open",
      }),
    }),
    async execute(_toolCallId, params) {
      const conn = getNvim();
      if (!conn) {
        return {
          content: [
            {
              type: "text",
              text: "Neovim is not connected.",
            },
          ],
          details: {},
        };
      }
      try {
        await conn.nvim.command(`e ${params.path}`);
        const bufnr = await conn.nvim.call("bufnr", "%");
        const buf = await conn.nvim.buffer;
        const lineCount = await buf.length;
        return {
          content: [
            {
              type: "text",
              text: `Opened ${params.path} — buffer #${bufnr}, ${lineCount} lines.`,
            },
          ],
          details: { bufnr, lines: lineCount, path: params.path },
        };
      } catch (e: any) {
        return {
          content: [{ type: "text", text: `Error: ${e.message}` }],
          details: { error: e.message },
        };
      }
    },
  });
}
