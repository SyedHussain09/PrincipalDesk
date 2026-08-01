import { z } from "zod";
import { runtimeConfig } from "./runtimeConfig";

const releaseManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    channel: z.literal("stable"),
    available: z.boolean(),
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    versionCode: z.number().int().positive(),
    releasedAt: z.iso.datetime().nullable(),
    downloadUrl: z.url().nullable(),
    sha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .nullable(),
    sizeBytes: z.number().int().positive().nullable(),
    mandatory: z.boolean(),
    minimumSupportedVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    releaseNotes: z.array(z.string().trim().min(1).max(240)).max(8)
  })
  .superRefine((manifest, context) => {
    if (
      manifest.available &&
      (!manifest.releasedAt || !manifest.downloadUrl || !manifest.sha256 || !manifest.sizeBytes)
    ) {
      context.addIssue({
        code: "custom",
        message: "An available release requires date, URL, checksum, and file size."
      });
    }
  });

export type ReleaseManifest = z.infer<typeof releaseManifestSchema>;

export async function fetchReleaseManifest(signal?: AbortSignal): Promise<ReleaseManifest> {
  const manifestUrl = new URL("/releases/latest.json", runtimeConfig.publicSiteUrl);
  manifestUrl.searchParams.set("check", Date.now().toString());
  const response = await fetch(manifestUrl, {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal: signal ?? null
  });
  if (!response.ok) throw new Error("release_manifest_unavailable");
  return releaseManifestSchema.parse(await response.json());
}

export function compareVersions(left: string, right: string): number {
  const leftParts = left.split(".").map(Number);
  const rightParts = right.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

export function hasNewerRelease(manifest: ReleaseManifest): boolean {
  return manifest.available && compareVersions(manifest.version, runtimeConfig.appVersion) > 0;
}
