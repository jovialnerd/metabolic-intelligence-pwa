import { quiet } from '../app/prefs';
import { REMINDERS_A_DAY } from '../today/inbox';
import { useBell } from './Alerts';
import { AlertsCard, SettingsTab } from './SettingsTab';

/** A way back to Today from the screens its header opens. */
function Back() {
  return (
    <a class="backlink" href="#/today" data-testid="back-today">
      ‹ Today
    </a>
  );
}

/**
 * You (1.10.0-alpha.30, navigation build 1): the avatar opens your profile and settings, which were the last of
 * Today's tabs. The warnings moved to Inbox, behind the bell.
 */
export function You() {
  return (
    <main class="screen" data-testid="you">
      <Back />
      <header class="screen-head">
        <h1>You</h1>
        <p>Your profile, your data, this device and how the app is set up for you.</p>
      </header>
      <SettingsTab />
    </main>
  );
}

/**
 * Inbox (board 100, navigation build 4): the bell opens warnings and reminders, and nothing else, grouped by time
 * scale. Warnings always light the bell; reminders at most two a day, and not in quiet hours.
 */
export function Inbox() {
  const bell = useBell();
  const alerts = bell.all;
  const q = quiet.value;
  return (
    <main class="screen" data-testid="inbox">
      <Back />
      <header class="screen-head">
        <h1>Inbox</h1>
        <p data-testid="inbox-count">
          {alerts.length ? `${bell.lit.length} new · ${alerts.length} in all. Each one leads to where it is fixed.` : 'Warnings and reminders land here while they apply.'}
        </p>
      </header>
      <AlertsCard alerts={alerts} lit={bell.lit} />
      <p class="small" data-testid="inbox-rules">
        Warnings always light the bell; reminders at most {REMINDERS_A_DAY} a day{q.on ? `, and not from ${q.from} to ${q.to}` : ''}.
        {bell.quiet && ` Quiet hours now: reminders wait until ${q.to}.`} Warnings say what to check and who to ask. Change this in <a href="#/you">You</a>.
      </p>
    </main>
  );
}
