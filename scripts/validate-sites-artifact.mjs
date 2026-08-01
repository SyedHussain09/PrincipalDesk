import { access } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const required = [
  resolve(root, "dist", "server", "index.js"),
  resolve(root, "dist", "client", "index.html"),
  resolve(root, "dist", "client", "manifest.webmanifest"),
  resolve(root, "dist", "client", "sw.js")
];
await Promise.all(required.map((path) => access(path)));

const { default: worker } = await import(pathToFileURL(required[0]).href);
const assetFetcher = {
  async fetch(request) {
    const path = new URL(request.url).pathname;
    return path === "/index.html"
      ? new Response("<!doctype html><title>PrincipalDesk</title>", {
          headers: { "content-type": "text/html" }
        })
      : new Response("Not found", { status: 404 });
  }
};
const response = await worker.fetch(
  new Request("https://principaldesk.openai.site/app/today", {
    headers: { accept: "text/html" }
  }),
  { ASSETS: assetFetcher }
);

if (response.status !== 200 || !(await response.text()).includes("PrincipalDesk")) {
  throw new Error("Sites SPA fallback did not return the client entry document.");
}
if (response.headers.get("x-content-type-options") !== "nosniff") {
  throw new Error("Sites security headers are missing.");
}

console.log("Sites artifact validated: PWA files, SPA fallback, and security headers are present.");
