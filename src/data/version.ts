import * as v from 'valibot';

/** Shape of dist/data/version.json, written at build time by vite.config.ts. */
export const VersionSchema = v.object({
  app: v.string(),
  mode: v.string(),
  built: v.string(),
  pack: v.nullable(v.string()),
  file: v.optional(v.string()),
  sha256: v.optional(v.string()),
  schema: v.optional(v.number()),
  note: v.optional(v.string())
});

export type VersionInfo = v.InferOutput<typeof VersionSchema>;

export function parseVersion(input: unknown): VersionInfo {
  return v.parse(VersionSchema, input);
}

/**
 * Asks the server which app and pack versions are live. cache: 'no-store'
 * bypasses every HTTP cache, so this works even if the server's cache headers
 * are wrong. Returns null when offline.
 */
export async function fetchVersion(base = import.meta.env.BASE_URL): Promise<VersionInfo | null> {
  try {
    const res = await fetch(`${base}data/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return parseVersion(await res.json());
  } catch {
    return null;
  }
}
