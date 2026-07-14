/**
 * Post-install setup: creates symlinks and mocks for test dependencies
 * that are normally provided by the PI runtime but not available locally.
 */
import { symlinkSync, mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const nm = resolve(__dirname, "node_modules");

// ── typebox → @sinclair/typebox ─────────────────────────────────
const typeboxLink = resolve(nm, "typebox");
const typeboxTarget = resolve(nm, "@sinclair/typebox");

try { rmSync(typeboxLink, { force: true }); } catch {}
if (existsSync(typeboxTarget)) {
  symlinkSync("@sinclair/typebox", typeboxLink, "dir");
  console.log("✔ typebox → @sinclair/typebox");
} else {
  console.log("⚠ @sinclair/typebox not found (run npm install first)");
}

// ── Mock @earendil-works/pi-coding-agent ─────────────────────────
const piDir = resolve(nm, "@earendil-works/pi-coding-agent");
try { rmSync(piDir, { recursive: true, force: true }); } catch {}
mkdirSync(piDir, { recursive: true });

writeFileSync(resolve(piDir, "package.json"), JSON.stringify({
  name: "@earendil-works/pi-coding-agent",
  type: "module",
  main: "./index.js",
  types: "./index.d.ts",
}, null, 2));

writeFileSync(resolve(piDir, "index.js"), "export {};\n");

writeFileSync(resolve(piDir, "index.d.ts"), [
  "export interface ExtensionAPI {",
  "  registerTool(def: {",
  "    name: string;",
  "    label?: string;",
  "    description: string;",
  "    promptSnippet?: string;",
  "    promptGuidelines?: string[];",
  "    parameters: any;",
  "    execute(id: string, params: any): Promise<any>;",
  "  }): void;",
  "  on(event: string, handler: (event: any, ctx?: any) => void): void;",
  "}",
].join("\n"));

console.log("✔ @earendil-works/pi-coding-agent mock created");
