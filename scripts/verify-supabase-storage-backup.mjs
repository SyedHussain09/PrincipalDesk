import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

const backupDirectory = path.resolve(
  process.env.STORAGE_BACKUP_DIR ?? process.argv[2] ?? "backups/storage"
);
const manifest = JSON.parse(await readFile(path.join(backupDirectory, "manifest.json"), "utf8"));

if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.buckets)) {
  throw new Error("Unsupported or invalid Storage backup manifest");
}

let verifiedObjects = 0;
let verifiedBytes = 0;

for (const bucket of manifest.buckets) {
  if (!bucket.id || !Array.isArray(bucket.objects)) {
    throw new Error("Invalid bucket entry in Storage backup manifest");
  }

  for (const object of bucket.objects) {
    if (!/^objects\/[a-f0-9]{64}\.bin$/u.test(object.storedFile)) {
      throw new Error("Unsafe object path in Storage backup manifest");
    }

    const objectPath = path.resolve(backupDirectory, ...object.storedFile.split("/"));
    const expectedRoot = `${backupDirectory}${path.sep}`;
    if (!objectPath.startsWith(expectedRoot)) {
      throw new Error("Storage backup object escapes the backup directory");
    }

    const contents = await readFile(objectPath);
    const digest = createHash("sha256").update(contents).digest("hex");
    if (digest !== object.sha256 || contents.length !== object.size) {
      throw new Error(`Storage backup integrity check failed in bucket ${bucket.id}`);
    }

    verifiedObjects += 1;
    verifiedBytes += contents.length;
  }
}

if (
  manifest.summary?.objectCount !== verifiedObjects ||
  manifest.summary?.byteCount !== verifiedBytes
) {
  throw new Error("Storage backup summary does not match its verified contents");
}

console.log(
  `Storage backup verified: ${manifest.buckets.length} bucket(s), ${verifiedObjects} object(s), ${verifiedBytes} byte(s)`
);
