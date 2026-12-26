import { useEffect, useState } from 'preact/hooks';
import type { ImportBatch } from '../data/db';
import { personalDb } from '../data/personal';
import { HC_EXPORT_SOURCE } from '../import/sources/hc-choice';
import { daysBetween, formatDay } from '../markers/dates';
import { STATUS_LABEL, type InputStatus } from '../markers/inputs';
import { localDay } from '../ui/day';

/**
 * Health Connect's scheduled export, the web app's way to Health Connect (1.10.0-alpha.22): a browser cannot read
 * Health Connect, but it can read the ZIP Health Connect saves to the phone's cloud drive every day.
 */

/** Days after the last import of the export when the next is due: it runs daily, so a week means it has stopped. */
export const HC_EXPORT_DUE_DAYS = 7;

/** The steps to turn the export on, folded away. */
export function HcExportSteps({ open = false }: { open?: boolean }) {
  return (
    <details class="small hcx-how" open={open} data-testid="hc-export-how">
      <summary>How to turn on Health Connect’s export</summary>
      <ol>
        <li>
          Open the phone’s <b>Settings</b> and search for <b>Health Connect</b> (Android 14 or later).
        </li>
        <li>
          Tap <b>Manage data</b>, then <b>Backup and restore</b>, then <b>Scheduled export</b>.
        </li>
        <li>
          Choose <b>Daily</b>, and Google Drive as where it goes.
        </li>
        <li>
          After the first export, download <b>Health Connect.zip</b> from Drive to the phone and import it here. Import the newest one whenever you like: what is already here is skipped.
        </li>
      </ol>
      <p>Health Connect’s first export can be empty; the next one has your data. The file holds everything in Health Connect, routes included: the app reads only workouts, sleep, body readings and blood pressure, and nothing leaves the phone.</p>
    </details>
  );
}

/** Inputs › Health Connect · scheduled export: when it was last imported, how to turn it on, and the way in. */
export function HcExportCard() {
  const [last, setLast] = useState<ImportBatch | null | undefined>(undefined);
  useEffect(() => {
    void personalDb()
      .imports.orderBy('createdAt')
      .reverse()
      .filter((b) => b.source === HC_EXPORT_SOURCE && !b.undoneAt)
      .first()
      .then((b) => setLast(b ?? null));
  }, []);
  const day = last ? localDay(new Date(last.createdAt)) : null;
  const age = day ? daysBetween(day, localDay()) : null;
  const status: InputStatus = age === null ? 'none' : age <= HC_EXPORT_DUE_DAYS ? 'fresh' : age <= 2 * HC_EXPORT_DUE_DAYS ? 'due' : 'overdue';
  const [label, cls] = STATUS_LABEL[status];
  return (
    <section class="card source" data-testid="source-hc-export">
      <div class="source__top">
        <b>Health Connect · scheduled export</b>
        {last !== undefined && (
          <span class={`pill ${cls}`} data-testid="status-hc-export">
            {label}
          </span>
        )}
      </div>
      <p class="small">
        Workouts, sleep, body scans and blood pressure your apps write to Health Connect · <b>{day ? `imported ${formatDay(day)}` : 'nothing yet'}</b>
      </p>
      <HcExportSteps />
      <div class="grid2">
        <a class="btn btn--small" href="#/markers/import" data-testid="hc-export-import">
          Import the export
        </a>
      </div>
    </section>
  );
}
