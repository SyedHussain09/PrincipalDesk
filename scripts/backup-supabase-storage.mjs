import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const requiredEnvironment = (name) => {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const supabaseUrl = requiredEnvironment("SUPABASE_URL");
const serviceRoleKey = requiredEnvironment("SUPABASE_SERVICE_ROLE_KEY");
const backupDirectory = path.resolve(process.env.STORAGE_BACKUP_DIR ?? "backups/storage");
const objectDirectory = path.join(backupDirectory, "objects");
const pageSize = 1_000;

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false
  }
});

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

const listAllFiles = async (bucketName, prefix = "", visited = new Set()) => {
  if (visited.has(prefix)) {
    throw new Error(`Storage listing cycle detected in bucket ${bucketName}`);
  }
  visited.add(prefix);

  const files = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase.storage.from(bucketName).list(prefix, {
      limit: pageSize,
      offset,
      sortBy: { column: "name", order: "asc" }
    });

    if (error) {
      throw new Error(`Unable to list bucket ${bucketName}: ${error.message}`);
    }

    const items = data ?? [];
    for (const item of items) {
      const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
      if (!item.metadata) {
        files.push(...(await listAllFiles(bucketName, fullPath, visited)));
      } else {
        files.push({
          fullPath,
          metadata: item.metadata
        });
      }
    }

    if (items.length < pageSize) break;
    offset += pageSize;
  }

  return files;
};

await mkdir(objectDirectory, { recursive: true, mode: 0o700 });

const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
if (bucketError) {
  throw new Error(`Unable to list Storage buckets: ${bucketError.message}`);
}

const manifest = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  sourceHost: new URL(supabaseUrl).host,
  buckets: []
};

let totalObjects = 0;
let totalBytes = 0;

for (const bucket of [...(buckets ?? [])].sort((left, right) => left.id.localeCompare(right.id))) {
  const files = await listAllFiles(bucket.id);
  const bucketManifest = {
    id: bucket.id,
    name: bucket.name,
    public: Boolean(bucket.public),
    fileSizeLimit: bucket.file_size_limit ?? null,
    allowedMimeTypes: bucket.allowed_mime_types ?? null,
    objects: []
  };

  for (const file of files.sort((left, right) => left.fullPath.localeCompare(right.fullPath))) {
    const { data, error } = await supabase.storage.from(bucket.id).download(file.fullPath);
    if (error) {
      throw new Error(`Unable to download an object from ${bucket.id}: ${error.message}`);
    }

    const contents = Buffer.from(await data.arrayBuffer());
    const digest = sha256(contents);
    const storedFile = path.posix.join("objects", `${digest}.bin`);
    const storedPath = path.join(objectDirectory, `${digest}.bin`);

    try {
      const existing = await stat(storedPath);
      if (existing.size !== contents.length) {
        throw new Error(`Content-addressed Storage collision for ${digest}`);
      }
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
      await writeFile(storedPath, contents, { mode: 0o600 });
    }

    bucketManifest.objects.push({
      path: file.fullPath,
      storedFile,
      size: contents.length,
      sha256: digest,
      metadata: file.metadata
    });
    totalObjects += 1;
    totalBytes += contents.length;
  }

  manifest.buckets.push(bucketManifest);
  console.log(`Backed up bucket ${bucket.id}: ${bucketManifest.objects.length} object(s)`);
}

manifest.summary = {
  bucketCount: manifest.buckets.length,
  objectCount: totalObjects,
  byteCount: totalBytes
};

await writeFile(
  path.join(backupDirectory, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
  { mode: 0o600 }
);

// Re-read the manifest before success so a truncated write cannot be reported as a backup.
JSON.parse(await readFile(path.join(backupDirectory, "manifest.json"), "utf8"));
console.log(
  `Storage backup complete: ${manifest.summary.bucketCount} bucket(s), ${totalObjects} object(s), ${totalBytes} byte(s)`
);
