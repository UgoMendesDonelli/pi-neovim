/**
 * pi-neovim — Neovim integration for pi coding agent.
 *
 * Connects to a Neovim instance via Unix socket and exposes
 * three tools to the LLM: neovim_eval_lua, neovim_command, neovim_open.
 *
 * Socket path: set PI_NEOVIM_SOCKET env var, defaults to /tmp/pi-neovim.sock
 * Fallback: spawns nvim --embed --headless if no socket found
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { connect, disconnect, type NvimConnection } from "./client.js";
import { registerTools } from "./tools.js";

export default function (pi: ExtensionAPI) {
  let connection: NvimConnection | null = null;

  const getNvim = (): NvimConnection | null => connection;

  /**
   * Reconnect to Neovim: disconnect current, then re-scan for socket
   * or fall back to embed. Returns the new connection info.
   */
  async function reconnect(): Promise<string> {
    // Graceful disconnect first
    if (connection) {
      try {
        await disconnect(connection);
      } catch {
        // ignore
      }
      connection = null;
    }

    const socketPath =
      process.env.PI_NEOVIM_SOCKET || "/tmp/pi-neovim.sock";

    connection = await connect(socketPath);
    if (connection.socketPath) {
      return `Reconnected via socket: ${connection.socketPath}`;
    } else {
      return "Reconnected (headless embed)";
    }
  }

  // Register tools eagerly (they handle missing connection gracefully)
  registerTools(pi, getNvim, reconnect);

  // ── Lifecycle: connect on session start ───────────────────────
  pi.on("session_start", async (_event, ctx) => {
    try {
      const msg = await reconnect();
      ctx.ui.notify(`pi-neovim: ${msg}`, "info");
    } catch (e: any) {
      ctx.ui.notify(
        `pi-neovim: connection failed — ${e.message}`,
        "warning"
      );
      connection = null;
    }
  });

  // ── Lifecycle: disconnect on shutdown ────────────────────────
  pi.on("session_shutdown", async (_event, ctx) => {
    if (connection) {
      try {
        await disconnect(connection);
      } catch {
        // ignore
      }
      connection = null;
      ctx.ui.notify("pi-neovim: disconnected", "info");
    }
  });
}
