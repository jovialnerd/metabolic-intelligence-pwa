import type { PersonalDB, SkinCheck, SkinDrivers, SkinSession } from '../data/db';
import { SIGN_KEYS, type SignKey, type Signs } from './signs';

/** Saving, listing and deleting skin checks. A check and its face crop are written and removed together. */

export async function saveCheck(db: PersonalDB, check: Omit<SkinCheck, 'id' | 'photoId'>, photo: Blob): Promise<number> {
  return db.transaction('rw', db.skinChecks, db.skinPhotos, async () => {
    const photoId = await db.skinPhotos.add({ blob: photo });
    return db.skinChecks.add({ ...check, photoId });
  }) as Promise<number>;
}

/** Newest first. */
export async function listChecks(db: PersonalDB): Promise<SkinCheck[]> {
  return (await db.skinChecks.orderBy('date').toArray()).reverse();
}

export async function photoOf(db: PersonalDB, check: SkinCheck): Promise<Blob | null> {
  if (check.photoId === undefined) return null;
  return (await db.skinPhotos.get(check.photoId))?.blob ?? null;
}

/** Deleting a check deletes its photo (requirement: deletable). */
export async function deleteCheck(db: PersonalDB, id: number): Promise<void> {
  await db.transaction('rw', db.skinChecks, db.skinPhotos, async () => {
    const c = await db.skinChecks.get(id);
    if (c?.photoId !== undefined) await db.skinPhotos.delete(c.photoId);
    await db.skinChecks.delete(id);
  });
}

export async function setSigns(db: PersonalDB, id: number, signs: Signs): Promise<void> {
  await db.skinChecks.update(id, { signs });
}

export async function setDrivers(db: PersonalDB, id: number, drivers: SkinDrivers): Promise<void> {
  await db.skinChecks.update(id, { drivers });
}

export async function saveSession(db: PersonalDB, s: Omit<SkinSession, 'id'>): Promise<number> {
  return db.skinSessions.add(s) as Promise<number>;
}

/** The newest repeat session read under these rules, or null. */
export async function latestSession(db: PersonalDB, rules: string): Promise<SkinSession | null> {
  const all = await db.skinSessions.orderBy('startedAt').reverse().toArray();
  return all.find((s) => s.rules === rules) ?? null;
}

/** Baseline (F3): the mean of each sign over the first 3 checks read under these rules, or null before then. */
export function baselineOf(checks: readonly SkinCheck[], rules: string): Record<SignKey, number> | null {
  const first = checks.filter((c) => c.signs?.rules === rules).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  if (first.length < 3) return null;
  const out = {} as Record<SignKey, number>;
  for (const k of SIGN_KEYS) out[k] = first.reduce((s, c) => s + c.signs![k], 0) / 3;
  return out;
}
