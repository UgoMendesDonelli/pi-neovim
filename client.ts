/**
 * Neovim client wrapper for pi-neovim extension.
 *
 * Connects to a running Neovim instance via Unix socket (preferred)
 * or spawns a headless embedded instance as fallback.
 */
import { attach, type NeovimClient } from "neovim";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import type { Logger } from "neovim/lib/utils/logger";

// ── No-op logger (prevents monkey-patching of console inside pi) ──
const noop = () => {};
const silentLogger: Logger = {
  info: noop,
  warn: noop,
  error: noop,
  debug: noop,
  level: "silent",
};

export interface NvimConnection {
  nvim: NeovimClient;
  /** The child process, if we spawned it ourselves (embed mode) */
  proc?: ChildProcess;
  /** Socket path, if using socket mode */
  socketPath?: string;
}

/**
 * Connect to Neovim via Unix socket.
 * Neovim must be started with: nvim --listen /tmp/pi-neovim.sock
 */
async function connectSocket(socketPath: string): Promise<NvimConnection> {
  if (!existsSync(socketPath)) {
    throw new Error(
      `Socket not found: ${socketPath}\nStart Neovim with: nvim --listen ${socketPath}`
    );
  }

  const nvim = attach({
    socket: socketPath,
    options: { logger: silentLogger },
  }) as NeovimClient;

  await nvim.generateApi();
  return { nvim, socketPath };
}

/**
 * Spawn a headless embedded Neovim instance and connect via stdio.
 */
async function connectEmbed(): Promise<NvimConnection> {
  const proc = spawn("nvim", ["--clean", "--embed", "--headless"], {
    stdio: ["pipe", "pipe", "pipe"],
  });

  // Prevent EPIPE/SIGPIPE crashes: catch stream errors on stdio pipes
  proc.stdin?.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code !== "EPIPE") throw err;
  });
  proc.stdout?.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code !== "EPIPE") throw err;
  });
  proc.stderr?.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code !== "EPIPE") throw err;
  });

  // Catch unexpected process exit
  proc.on("error", (_err) => {
    // Process-level errors (spawn failures) are handled by the caller
  });

  const nvim = attach({
    proc,
    options: { logger: silentLogger },
  }) as NeovimClient;

  await nvim.generateApi();

  // Log stderr in case Neovim complains
  proc.stderr?.on("data", (data: Buffer) => {
    // silently ignore for now; could pipe to pi's debug log
  });

  proc.on("exit", (code) => {
    // Neovim exited
  });

  return { nvim, proc };
}

/**
 * Main entry point: tries socket first, falls back to embed.
 */
export async function connect(
  socketPath?: string
): Promise<NvimConnection> {
  if (socketPath && existsSync(socketPath)) {
    return connectSocket(socketPath);
  }

  // Try well-known socket paths
  const candidates = [
    socketPath,
    process.env.PI_NEOVIM_SOCKET,
    process.env.NVIM,
    "/tmp/pi-neovim.sock",
  ].filter(Boolean) as string[];

  for (const path of candidates) {
    if (existsSync(path)) {
      return connectSocket(path);
    }
  }

  // Fallback: spawn embed
  return connectEmbed();
}

/**
 * Shut down the connection. If we spawned the process, quit nvim.
 */
export async function disconnect(conn: NvimConnection): Promise<void> {
  try {
    // Try graceful quit first, but don't wait forever
    if (conn.proc && conn.proc.exitCode === null) {
      try {
        await Promise.race([
          conn.nvim.quit(),
          new Promise((resolve) => setTimeout(resolve, 500)),
        ]);
      } catch {
        // nvim.quit may throw EPIPE if process already dying
      }
      try {
        conn.proc.kill();
      } catch {
        // already dead
      }
    }
    // For socket connections, just drop the reference.
    // The user may want to keep editing in their Neovim instance.
  } catch {
    // ignore all disconnect errors
  }
}
