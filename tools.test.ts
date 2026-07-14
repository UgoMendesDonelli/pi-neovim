/**
 * Tests for tools.ts — Tool registration and execution.
 *
 * Run: node --experimental-strip-types --experimental-test-module-mocks --test tools.test.ts
 */
import { describe, it, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";

// ═══════════════════════════════════════════════════════════════
// Minimal fake PI ExtensionAPI
// ═══════════════════════════════════════════════════════════════
interface ToolDef {
  name: string;
  execute: (id: string, params: any) => Promise<any>;
}

function fakePI() {
  const tools: Record<string, ToolDef> = {};
  return {
    registerTool: mock.fn((def: ToolDef) => {
      tools[def.name] = def;
    }),
    tools,
    on: mock.fn(),
  };
}

function fakeConnection() {
  return {
    nvim: {
      lua: mock.fn((_code: string) => Promise.resolve("lua result")),
      command: mock.fn((_cmd: string) => Promise.resolve()),
      commandOutput: mock.fn((_cmd: string) => Promise.resolve("command output")),
      call: mock.fn((_fn: string, ..._args: any[]) => Promise.resolve(42)),
      buffer: { length: Promise.resolve(100) },
    },
    proc: undefined,
    socketPath: "/tmp/test.sock",
  };
}

// ═══════════════════════════════════════════════════════════════
// Import and register tools
// ═══════════════════════════════════════════════════════════════
// We import the real registerTools and test it with fakes
import { registerTools } from "./tools.js";

function setupTools(connected: boolean = true) {
  const pi = fakePI();
  const conn = connected ? fakeConnection() : null;
  const getNvim = () => conn;
  const reconnect = mock.fn(() =>
    Promise.resolve("Reconnected via socket: /tmp/test.sock")
  );

  registerTools(pi as any, getNvim, reconnect);

  return { pi, conn, reconnect };
}

// ═══════════════════════════════════════════════════════════════
// Tests
// ═══════════════════════════════════════════════════════════════

describe("tools.ts", () => {
  describe("tool registration", () => {
    it("should register all 4 tools", () => {
      const { pi } = setupTools();
      const names = pi.registerTool.mock.calls.map((c: any) => c.arguments[0].name);
      assert.deepEqual(names.sort(), [
        "neovim_command",
        "neovim_eval_lua",
        "neovim_open",
        "neovim_reconnect",
      ].sort());
    });
  });

  describe("neovim_eval_lua", () => {
    it("should execute Lua and return result", async () => {
      const { pi } = setupTools();
      const result = await pi.tools["neovim_eval_lua"].execute("id1", {
        code: "return 42",
      });
      assert.equal(result.content[0].type, "text");
      assert.equal(result.content[0].text, "lua result");
    });

    it("should return error message when not connected", async () => {
      const { pi } = setupTools(false);
      const result = await pi.tools["neovim_eval_lua"].execute("id1", {
        code: "return 42",
      });
      assert.match(
        result.content[0].text,
        /not connected/i,
        "should say not connected"
      );
    });

    it("should handle Lua execution errors", async () => {
      const { pi, conn } = setupTools();
      conn!.nvim.lua = mock.fn(() =>
        Promise.reject(new Error("syntax error"))
      );
      const result = await pi.tools["neovim_eval_lua"].execute("id1", {
        code: "invalid lua",
      });
      assert.match(result.content[0].text, /Lua error/);
      assert.match(result.content[0].text, /syntax error/);
    });

    it("should format nil result as string", async () => {
      const { pi, conn } = setupTools();
      conn!.nvim.lua = mock.fn(() => Promise.resolve(null));
      const result = await pi.tools["neovim_eval_lua"].execute("id1", {
        code: "return nil",
      });
      assert.equal(result.content[0].text, "nil");
    });
  });

  describe("neovim_command", () => {
    it("should execute Ex command successfully", async () => {
      const { pi } = setupTools();
      const result = await pi.tools["neovim_command"].execute("id2", {
        cmd: "e file.ts",
      });
      assert.match(result.content[0].text, /command output/);
    });

    it("should strip leading colon from command", async () => {
      const { pi, conn } = setupTools();
      await pi.tools["neovim_command"].execute("id2", {
        cmd: ":e file.ts",
      });
      // The cleaned command passed to commandOutput should not have colon
      const callArgs = conn!.nvim.commandOutput.mock.calls[0]
        ?.arguments as any;
      assert.equal(callArgs?.[0], "e file.ts");
    });

    it("should return error when not connected", async () => {
      const { pi } = setupTools(false);
      const result = await pi.tools["neovim_command"].execute("id2", {
        cmd: "e file.ts",
      });
      assert.match(result.content[0].text, /not connected/i);
    });

    it("should handle command errors", async () => {
      const { pi, conn } = setupTools();
      conn!.nvim.commandOutput = mock.fn(() =>
        Promise.reject(new Error("E486: Pattern not found"))
      );
      const result = await pi.tools["neovim_command"].execute("id2", {
        cmd: "%s/nonexistent/replace/g",
      });
      assert.match(result.content[0].text, /Error/);
      assert.match(result.content[0].text, /E486/);
    });
  });

  describe("neovim_open", () => {
    it("should open file and return buffer info", async () => {
      const { pi } = setupTools();
      const result = await pi.tools["neovim_open"].execute("id3", {
        path: "/tmp/test.ts",
      });
      assert.match(result.content[0].text, /Opened/);
      assert.match(result.content[0].text, /\/tmp\/test\.ts/);
    });

    it("should return error when not connected", async () => {
      const { pi } = setupTools(false);
      const result = await pi.tools["neovim_open"].execute("id3", {
        path: "/tmp/test.ts",
      });
      assert.match(result.content[0].text, /not connected/i);
    });
  });

  describe("neovim_reconnect", () => {
    it("should call reconnect function", async () => {
      const { pi, reconnect } = setupTools();
      const result = await pi.tools["neovim_reconnect"].execute("id4", {});
      assert.equal(reconnect.mock.calls.length, 1);
      assert.match(result.content[0].text, /Reconnected/);
    });

    it("should handle reconnect failure", async () => {
      const { pi, reconnect } = setupTools();
      reconnect.mock.mockImplementation(() =>
        Promise.reject(new Error("connection refused"))
      );
      const result = await pi.tools["neovim_reconnect"].execute("id4", {});
      assert.match(result.content[0].text, /Reconnect failed/);
      assert.match(result.content[0].text, /connection refused/);
    });
  });
});
