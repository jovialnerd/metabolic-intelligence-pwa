import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { DataPack, PackPointer } from '../../src/data/pack-types';

const root = resolve(import.meta.dirname, '../..');
export const pointer = JSON.parse(readFileSync(resolve(root, 'public/data/pack.json'), 'utf8')) as PackPointer;
export const packText = readFileSync(resolve(root, 'public/data', pointer.file ?? 'missing.json'), 'utf8');
export const pack = JSON.parse(packText) as DataPack;
export const schema = JSON.parse(readFileSync(resolve(root, 'schema/datapack.schema.json'), 'utf8'));
