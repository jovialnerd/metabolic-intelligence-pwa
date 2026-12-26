import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { DataPack, PackPointer } from '../../src/data/pack-types';

const root = resolve(import.meta.dirname, '../..');
export const pointer = JSON.parse(readFileSync(resolve(root, 'public/data/pack.json'), 'utf8')) as PackPointer;
export const packText = readFileSync(resolve(root, 'public/data', pointer.file ?? 'missing.json'), 'utf8');
export const pack = JSON.parse(packText) as DataPack;
export const schema = JSON.parse(readFileSync(resolve(root, pack.schema === 2 ? 'schema/datapack-2.schema.json' : 'schema/datapack.schema.json'), 'utf8'));
/** The last schema-1 pack, kept for the tests that compare the two (1.10.0-alpha.61). */
export const packV09 = JSON.parse(readFileSync(resolve(root, 'public/data/datapack-v09.json'), 'utf8')) as DataPack;
