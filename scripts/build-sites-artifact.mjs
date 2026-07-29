import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webBuild = resolve(root, "apps", "web", "dist");
const output = resolve(root, "dist");
const clientOutput = resolve(output, "client");
const serverOutput = resolve(output, "server");

await rm(output, { force: true, recursive: true });
await mkdir(clientOutput, { recursive: true });
await mkdir(serverOutput, { recursive: true });
await cp(webBuild, clientOutput, { recursive: true });

const worker = await readFile(resolve(root, "sites", "worker.js"), "utf8");
await writeFile(resolve(serverOutput, "index.js"), worker, "utf8");

console.log("Sites artifact staged: Cloudflare Worker entrypoint plus static PWA client.");
