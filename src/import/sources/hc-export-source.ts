import type { SourceAdapter } from '../types';
import { HC_EXPORT_SOURCE } from './hc-choice';

/**
 * The import adapter for Health Connect's export ZIP. Recognising and summarising read only the ZIP's index; the
 * reader itself (src/import/sources/hc-export-parse.ts) loads when an export is read, so the app's start does not
 * carry it. The batch is labelled "Health Connect export"; its rows keep the app that wrote them as their source
 * (polar, withings, …) and Health Connect's record id, exactly as the Android app's sync stores them.
 */

export { HC_EXPORT_SOURCE };

/** The database inside the ZIP (also in hc-export.ts, which this file does not load). */
const DB = 'health_connect_export.db';
const MB = 1024 * 1024;

export const hcExport: SourceAdapter = {
  id: HC_EXPORT_SOURCE,
  label: 'Health Connect',
  recognise: (src) => (src.kind === 'zip' && src.names.includes(DB) ? 0.98 : 0),
  summarise(src) {
    const size = src.sizeOf(DB);
    return {
      title: 'Health Connect export',
      lines: [
        `Health Connect’s own database${size ? `, ${Math.max(1, Math.round(size / MB))} MB once unpacked` : ''}. It is unpacked and read on this phone; nothing is sent anywhere.`,
        'Read: workouts with their heart rate, calories and distance, sleep with its stages, weight and body composition, the scale’s heart rate, blood pressure, and VO₂max from a fitness test.',
        'Not read: steps, routes (GPS), speed, and calories or distance outside workouts.',
        'Each kind comes from one app, as set in Markers › Inputs. Records already on this phone are skipped.'
      ]
    };
  },
  async parse(src, opts) {
    const { parseHcExport } = await import('./hc-export-parse');
    return parseHcExport(src, opts);
  }
};
