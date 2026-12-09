import { openPersonalDb, type PersonalDB } from './db';

let db: PersonalDB | null = null;

/** The personal database (DB 2) for this build mode, opened once. */
export function personalDb(): PersonalDB {
  db ??= openPersonalDb(import.meta.env.MODE);
  return db;
}
