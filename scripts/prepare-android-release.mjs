import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";

function argument(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? null : (process.argv[index + 1] ?? null);
}

const apkPath = argument("--apk");
const version = argument("--version");
const versionCode = Number(argument("--version-code"));
const downloadUrl = argument("--download-url");
const minimumSupportedVersion = argument("--minimum-version") ?? version;
const mandatory = process.argv.includes("--mandatory");
const notes = process.argv
  .flatMap((value, index, values) => (value === "--note" ? [values[index + 1]] : []))
  .filter((value) => typeof value === "string" && value.trim().length > 0);

const failures = [];
if (!apkPath || !existsSync(resolve(apkPath))) failures.push("--apk must identify a signed APK");
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  failures.push("--version must use major.minor.patch");
}
if (!Number.isInteger(versionCode) || versionCode < 1) {
  failures.push("--version-code must be a positive integer");
}
if (!downloadUrl || !/^https:\/\//i.test(downloadUrl)) {
  failures.push("--download-url must be an HTTPS URL");
}
if (!minimumSupportedVersion || !/^\d+\.\d+\.\d+$/.test(minimumSupportedVersion)) {
  failures.push("--minimum-version must use major.minor.patch");
}
if (notes.length > 8 || notes.some((note) => note.length > 240)) {
  failures.push("Use no more than eight --note values, each at most 240 characters");
}
if (failures.length > 0) {
  console.error("Android release manifest preparation failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

const absoluteApkPath = resolve(apkPath);
if (extname(absoluteApkPath).toLowerCase() !== ".apk") {
  throw new Error("The release artifact must have an .apk extension.");
}

const file = readFileSync(absoluteApkPath);
const manifest = {
  schemaVersion: 1,
  channel: "stable",
  available: true,
  version,
  versionCode,
  releasedAt: new Date().toISOString(),
  downloadUrl,
  sha256: createHash("sha256").update(file).digest("hex"),
  sizeBytes: statSync(absoluteApkPath).size,
  mandatory,
  minimumSupportedVersion,
  releaseNotes: notes.length > 0 ? notes : [`PrincipalDesk ${version} production release.`]
};

const manifestPath = resolve("apps/web/public/releases/latest.json");
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
console.log(`Android release manifest prepared for PrincipalDesk ${version}.`);
console.log(`SHA-256: ${manifest.sha256}`);
