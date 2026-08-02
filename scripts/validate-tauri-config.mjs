import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const tauriRoot = resolve(root, "apps", "tauri", "src-tauri");
const config = JSON.parse(readFileSync(resolve(tauriRoot, "tauri.conf.json"), "utf8"));
const capability = JSON.parse(
  readFileSync(resolve(tauriRoot, "capabilities", "default.json"), "utf8")
);
const cargo = readFileSync(resolve(tauriRoot, "Cargo.toml"), "utf8");

const failures = [];
if (config.productName !== "PrincipalDesk") failures.push("PrincipalDesk product name");
if (config.identifier !== "pk.principaldesk.app") failures.push("stable application identifier");
if (config.app?.windows?.[0]?.title !== "PrincipalDesk")
  failures.push("PrincipalDesk window title");
if (config.build?.frontendDist !== "../../web/dist") failures.push("shared web build path");
if (!config.bundle?.targets?.includes("msi") || !config.bundle?.targets?.includes("nsis")) {
  failures.push("Windows MSI and NSIS targets");
}
for (const icon of ["icons/icon.ico", "icons/icon.icns", "icons/128x128.png"]) {
  if (!config.bundle?.icon?.includes(icon) || !existsSync(resolve(tauriRoot, icon))) {
    failures.push(`bundle icon ${icon}`);
  }
}
if (!config.app?.security?.csp?.includes("object-src 'none'")) failures.push("restricted CSP");
if (capability.permissions?.length !== 1 || capability.permissions[0] !== "core:default") {
  failures.push("minimal default capability");
}
for (const relativePath of ["src/lib.rs", "src/main.rs", "build.rs", "Cargo.toml"]) {
  if (!existsSync(resolve(tauriRoot, relativePath))) failures.push(relativePath);
}
if (!cargo.includes('tauri = { version = "=2.11.5"')) failures.push("pinned Tauri crate");

if (failures.length > 0) {
  throw new Error(`Tauri configuration validation failed: ${failures.join(", ")}`);
}

process.stdout.write(
  "Tauri configuration validated: minimal capabilities, CSP, shared frontend, Windows targets.\n"
);
