import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const requiredEnvironment = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const supabaseUrl = requiredEnvironment("RESTORE_SUPABASE_URL");
const serviceRoleKey = requiredEnvironment("RESTORE_SUPABASE_SERVICE_ROLE_KEY");
const backupDirectory = path.resolve(process.env.STORAGE_BACKUP_DIR ?? "backups/storage");
const restoreUrl = new URL(supabaseUrl);
const isLocalRestore = ["127.0.0.1", "localhost", "::1"].includes(restoreUrl.hostname);

if (!isLocalRestore && process.env.ALLOW_REMOTE_STORAGE_RESTORE !== "true") {
  throw new Error(
    "Remote Storage restore is blocked. Use an isolated local target or explicitly set ALLOW_REMOTE_STORAGE_RESTORE=true."
  );
}

const manifest = JSON.parse(await readFile(path.join(backupDirectory, "manifest.json"), "utf8"));
if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.buckets)) {
  throw new Error("Unsupported or invalid Storage backup manifest");
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false
  }
});

const { data: existingBuckets, error: listError } = await supabase.storage.listBuckets();
if (listError) throw new Error(`Unable to inspect restore target: ${listError.message}`);
const existingBucketIds = new Set((existingBuckets ?? []).map((bucket) => bucket.id));

let restoredObjects = 0;

for (const bucket of manifest.buckets) {
  const bucketOptions = {
    public: Boolean(bucket.public),
    ...(bucket.fileSizeLimit == null ? {} : { fileSizeLimit: bucket.fileSizeLimit }),
    ...(bucket.allowedMimeTypes == null ? {} : { allowedMimeTypes: bucket.allowedMimeTypes })
  };

  if (existingBucketIds.has(bucket.id)) {
    const { error } = await supabase.storage.updateBucket(bucket.id, bucketOptions);
    if (error) throw new Error(`Unable to update restore bucket ${bucket.id}: ${error.message}`);
  } else {
    const { error } = await supabase.storage.createBucket(bucket.id, bucketOptions);
    if (error) throw new Error(`Unable to create restore bucket ${bucket.id}: ${error.message}`);
  }

  for (const object of bucket.objects) {
    if (!/^objects\/[a-f0-9]{64}\.bin$/u.test(object.storedFile)) {
      throw new Error("Unsafe object path in Storage backup manifest");
    }

    const contents = await readFile(path.resolve(backupDirectory, ...object.storedFile.split("/")));
    const digest = createHash("sha256").update(contents).digest("hex");
    if (digest !== object.sha256 || contents.length !== object.size) {
      throw new Error(`Storage backup integrity check failed in bucket ${bucket.id}`);
    }

    const { error: uploadError } = await supabase.storage
      .from(bucket.id)
      .upload(object.path, contents, {
        upsert: true,
        contentType: object.metadata?.mimetype ?? "application/octet-stream",
        cacheControl: String(
          object.metadata?.cacheControl ?? object.metadata?.cache_control ?? "3600"
        )
      });
    if (uploadError) {
      throw new Error(`Unable to restore an object to ${bucket.id}: ${uploadError.message}`);
    }

    const { data: restored, error: downloadError } = await supabase.storage
      .from(bucket.id)
      .download(object.path);
    if (downloadError) {
      throw new Error(
        `Unable to verify a restored object in ${bucket.id}: ${downloadError.message}`
      );
    }
    const restoredContents = Buffer.from(await restored.arrayBuffer());
    const restoredDigest = createHash("sha256").update(restoredContents).digest("hex");
    if (restoredDigest !== object.sha256 || restoredContents.length !== object.size) {
      throw new Error(`Restored Storage object differs in bucket ${bucket.id}`);
    }

    restoredObjects += 1;
  }

  console.log(`Restored and verified bucket ${bucket.id}: ${bucket.objects.length} object(s)`);
}

console.log(
  `Storage restore drill complete: ${manifest.buckets.length} bucket(s), ${restoredObjects} object(s)`
);
