import { haptics, loadHaptics, setHaptics } from '../today/haptics';
import { hasLifestyle } from '../lifestyle/has';
import { calm, quiet, setCalm, setQuiet } from '../app/prefs';
import { GROUP_OF, GROUP_ORDER, GROUP_TITLE } from '../today/inbox';
import { acceptUpdate, offlineReady } from '../app/sw-register';
import { canPromptInstall, isIOS, isStandalone, promptInstall } from '../app/install';
import { packState } from '../data/pack-state';
import { persistState, storageEstimate } from '../data/storage';
import type { Alert } from '../today/alerts';
import { StatusDot } from './FocusCards';
import { useEffect, useState } from 'preact/hooks';
import { askShellForAccess, pingShell, refreshShellStatus, shell, shellRefusedOrigin } from '../app/shell';
import { ICON, Icon } from './TodayCards';
import { scienceOn, setScience, setup, SETUP_ROUTE } from '../setup/setup';
import { LAYOUTS, layoutNow, loadLayout } from '../today/layouts';
import { setupDay, setupLine } from '../setup/rules';
import { coachOnlySetup } from '../today/first-week-prefs';
import { localDay } from '../ui/day';
import { goBack, loadPrevious, type PreviousSetup } from '../setup/previous';
import { getSetting, setSetting } from '../data/settings';
import { PAYOFF_KEY } from '../today/payoff';
import { HeadIcon } from '../ui/head-icons';
import { lazyPart } from '../app/lazy';

// The credit (Phase 17; 1.10.0-alpha.76): loaded with this screen's first visit, its line height held meanwhile.
const Credit = lazyPart(() => import('../ui/Credit').then((m) => m.Credit), { hold: 33 });

/** What onboarding set up, Change to run it again, and Show the science (a free display setting). */
function SetupCard() {
  const s = setup.value;
  const sci = scienceOn.value;
  return (
    <section class="card setcard" aria-labelledby="yoursetup-h" data-testid="your-setup">
      <h2 id="yoursetup-h" class="eyebrow ehead"><HeadIcon f="setup" />Your Setup</h2>
      <SetRow
        icon={ICON.person}
        tone="icon--accent"
        title={s && !s.kept ? setupLine(s) : 'Set up for a goal'}
        sub={s && !s.kept ? 'Change runs the setup again. Your data stays as it is.' : 'This phone kept its setup from before onboarding. Change sets it up for what describes you; your data stays as it is.'}
        href={SETUP_ROUTE}
        testid="setup-change-settings"
      />
      <GoBackRow />
      <SetRow
        icon="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"
        tone="icon--sun"
        title="Replay the welcome"
        sub="The four welcome screens again. Nothing changes: your setup and data stay as they are."
        href="#/today/welcome"
        testid="replay-welcome"
      />
      <div class="setrow">
        <span class="setrow__icon"><Icon d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" size={20} class="tone-sleep" /></span>
        <span class="setrow__text"><b id="sci-l">Show the science</b><span class="small">Terms like RFD, mTOR or PhenoAge beside the plain words. Free.</span></span>
        <button type="button" class="switch" role="switch" aria-checked={sci} aria-labelledby="sci-l" onClick={() => void setScience(!sci)} data-testid="science-switch"><span /></button>
      </div>
      <ProofSwitch />
    </section>
  );
}

/** Proof cards (Phase 6, build D, 1.10.0-alpha.39): the payoff card a day or three after a Recover morning. */
function ProofSwitch() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { void getSetting<boolean>(PAYOFF_KEY, true).then(setOn); }, []);
  if (on === null) return null;
  return (
    <div class="setrow">
      <span class="setrow__icon"><Icon d="M4 19h16M7 15l3-4 3 2 4-6" size={20} class="icon--accent" /></span>
      <span class="setrow__text"><b id="proof-l">Proof cards</b><span class="small">After a Recover morning, what you did and what moved. Came before, not proof.</span></span>
      <button type="button" class="switch" role="switch" aria-checked={on} aria-labelledby="proof-l" onClick={() => { setOn(!on); void setSetting(PAYOFF_KEY, !on); }} data-testid="proof-switch"><span /></button>
    </div>
  );
}

const BACK = 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11';

const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);

/**
 * Your App (navigation build 4, 1.10.0-alpha.44; board 99): Calm mode and Inbox quiet hours, kept on this device.
 * Neither hides a guardrail, a value to watch or a warning.
 */
function YourAppCard() {
  loadHaptics();
  useEffect(() => { void loadLayout(); }, []);
  const on = calm.value;
  const q = quiet.value;
  return (
    <section class="card setcard" aria-labelledby="yourapp-h" data-testid="your-app">
      <h2 id="yourapp-h" class="eyebrow ehead"><HeadIcon f="setup" />Your App</h2>
      <div class="setrow">
        <span class="setrow__icon"><Icon d={ICON.moon} size={20} class="tone-sleep" /></span>
        <span class="setrow__text">
          <b id="calm-l">Calm mode</b>
          <span class="small">Hides daily scores (the numbers on the briefing, Readiness, Night Signals and Cardio Load){hasLifestyle() ? ' and Today’s Priorities' : ''} and shows your four weeks instead. No streaks. Guardrails and values to watch always show.</span>
        </span>
        <button type="button" class="switch" role="switch" aria-checked={on} aria-labelledby="calm-l" onClick={() => setCalm(!on)} data-testid="calm-switch"><span /></button>
      </div>
      <div class="setrow">
        <span class="setrow__icon"><Icon d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" size={20} class="icon--accent" /></span>
        <span class="setrow__text">
          <b id="quiet-l">Quiet hours</b>
          <span class="small">Reminders wait and the bell stays dark; warnings always show. At most two reminders a day light the bell.</span>
        </span>
        <button type="button" class="switch" role="switch" aria-checked={q.on} aria-labelledby="quiet-l" onClick={() => setQuiet({ ...q, on: !q.on })} data-testid="quiet-switch"><span /></button>
      </div>
      <div class="setrow">
        <span class="setrow__icon"><Icon d="M5 9v6M19 9v6M8 5h8v14H8z" size={20} class="icon--accent" /></span>
        <span class="setrow__text">
          <b id="tick-l">Vibrate on swipe</b>
          <span class="small">A short tick when a swipe on Today, Week or Month lands on another day, week or month. Android only: iPhone browsers cannot vibrate.</span>
        </span>
        <button type="button" class="switch" role="switch" aria-checked={haptics.value} aria-labelledby="tick-l" onClick={() => setHaptics(!haptics.value)} data-testid="haptics-switch"><span /></button>
      </div>
      {q.on && (
        <div class="quietrow" data-testid="quiet-hours">
          <label>From <select value={q.from} onChange={(e) => setQuiet({ ...q, from: (e.currentTarget as HTMLSelectElement).value })} data-testid="quiet-from">{HOURS.map((h) => <option key={h} value={h}>{h}</option>)}</select></label>
          <label>to <select value={q.to} onChange={(e) => setQuiet({ ...q, to: (e.currentTarget as HTMLSelectElement).value })} data-testid="quiet-to">{HOURS.map((h) => <option key={h} value={h}>{h}</option>)}</select></label>
        </div>
      )}
      <SetRow icon="M4 5h16v4H4zM4 12h7v7H4zM14 12h6v7h-6z" tone="icon--accent" title="Today’s layout" sub={`How Today opens: ${LAYOUTS[layoutNow(setup.value)].name}`} href="#/you/layout" testid="layout-row" />
      {setup.value && !coachOnlySetup(setup.value) && (() => {
        const d = setupDay(setup.value, localDay());
        return <SetRow icon="M7 3v3M17 3v3M4 8h16M5 5h14v15H5z" tone="icon--accent" title="Your first week" sub={d === null ? 'The seven first steps and the week in short' : `Day ${d} of 7: the steps and the week so far`} href="#/today/first" testid="first-week-row" />;
      })()}
      <SetRow icon="M4 6h16M4 12h10M4 18h6" tone="icon--accent" title="Where each screen opens" sub="Map, Library, Training and Stack open on the view your profile needs first" href="#/you/opens" testid="opens-link" />
    </section>
  );
}

/**
 * Go back to the setup you had before onboarding last ran (1.10.0-alpha.25). It swaps the two, so a second go back
 * returns; only what a setup holds changes (My Focus, week, wake and sleep times, sports, Show the science).
 */
function GoBackRow() {
  const s = setup.value;
  const [prev, setPrev] = useState<PreviousSetup | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    void loadPrevious().then(setPrev);
  }, [s]);
  if (!prev) return null;
  const what = (p: PreviousSetup['setup']) => (p.kept ? 'Your setup from before onboarding.' : setupLine(p));
  async function back() {
    if (!confirm) return setConfirm(true);
    setConfirm(false);
    const was = await goBack();
    if (was) setDone(`Back to your previous setup. ${what(was.setup)} Go back again returns to the one you just left.`);
  }
  return (
    <>
      <SetRow
        icon={BACK}
        tone="icon--accent"
        title="Go back to the previous setup"
        sub={`${what(prev.setup)} Your data stays as it is.`}
        testid="setup-back"
        right={
          <button type="button" class="btn btn--small btn--outline" onClick={() => void back()} data-testid="setup-back-go">
            {confirm ? 'Tap again' : 'Go back'}
          </button>
        }
      />
      {done && <p class="small setcard__note" role="status" data-testid="setup-back-done">{done}</p>}
    </>
  );
}

const ALERT_ICON: Record<Alert['id'], string> = {
  health: 'M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z',
  limits: ICON.bolt,
  backup: 'M4 5c0 1.7 3.6 3 8 3s8-1.3 8-3-3.6-3-8-3-8 1.3-8 3zM4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  inputs: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  persist: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  update: 'M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5',
  pack: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  review: ICON.chart,
  playbook: 'M4 6h16M4 12h10M4 18h6'
};
const TONE: Record<Alert['tone'], string> = { act: 'icon--alert', watch: 'icon--amber', info: 'icon--accent' };

const CHEV = 'M9 5l7 7-7 7';

function SetRow({ icon, tone, title, sub, href, right, testid, lit }: { icon: string; tone: string; title: string; sub: string; href?: string; right?: preact.ComponentChildren; testid?: string; lit?: boolean }) {
  const mark = lit === undefined ? undefined : lit ? 'yes' : 'no';
  const inner = (
    <>
      <span class="setrow__icon"><Icon d={icon} size={20} class={tone} /></span>
      <span class="setrow__text"><b>{title}</b><span class="small">{sub}</span></span>
      {right ?? (href && <Icon d={CHEV} size={18} class="icon--muted" />)}
    </>
  );
  return href ? <a class="setrow" href={href} data-testid={testid} data-lit={mark}>{inner}</a> : <div class="setrow" data-testid={testid} data-lit={mark}>{inner}</div>;
}

/**
 * Warnings and notifications: one row each, only while it applies. In Inbox (navigation build 4) they come grouped by
 * time scale: warnings first, then today, this week and the long term; `lit` marks the ones lighting the bell.
 */
export function AlertsCard({ alerts, lit }: { alerts: Alert[]; lit?: readonly Alert[] }) {
  const groups = lit ? GROUP_ORDER.map((g) => ({ g, rows: alerts.filter((a) => GROUP_OF[a.id] === g) })).filter((x) => x.rows.length) : [{ g: null, rows: alerts }];
  return (
    <section class="card setcard" aria-labelledby="alerts-h" data-testid="alerts">
      <div class="setcard__head">
        <h2 id="alerts-h" class="eyebrow ehead"><HeadIcon f="safety" />Warnings and Notifications</h2>
        {alerts.length > 0 && <span class="countdot" aria-label={`${alerts.length} waiting`}>{alerts.length}</span>}
      </div>
      {alerts.length === 0 && (
        <p class="setcard__none" data-testid="alerts-none"><StatusDot tone="good" />Nothing needs you right now.</p>
      )}
      {groups.map(({ g, rows }) => (
        <div key={g ?? 'all'} class="inboxgrp" data-testid={g ? `inbox-group-${g}` : undefined}>
          {g && <h3 class="eyebrow inboxgrp__t">{GROUP_TITLE[g]}</h3>}
          {rows.map((a) => (
            <SetRow
              key={a.id}
              icon={ALERT_ICON[a.id]}
              tone={TONE[a.tone]}
              title={a.title}
              sub={a.sub}
              href={a.href}
              testid={`alert-${a.id}`}
              lit={lit ? lit.includes(a) : undefined}
              right={a.id === 'update' ? <button type="button" class="btn btn--small btn--primary" onClick={acceptUpdate}>Update</button> : undefined}
            />
          ))}
        </div>
      ))}
    </section>
  );
}

const PERSIST_TEXT = {
  unknown: ['Not checked', 'pill--warn'],
  persisted: ['Kept', 'pill--ok'],
  'not-persisted': ['May be cleared', 'pill--warn'],
  unsupported: ['Not supported', 'pill--alert']
} as const;

const PHONE = 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2';
const HC_TEXT: Record<string, string> = { available: 'Health Connect ready', needsUpdate: 'Health Connect needs an update', unavailable: 'No Health Connect on this phone' };

/** Shown only inside the Android app (the Health Connect spike), once it has connected. */
function AndroidAppCard() {
  const s = shell.value;
  const refused = shellRefusedOrigin.value;
  const [note, setNote] = useState<string | null>(null);
  if (!s && !refused) return null;
  const run = (what: () => Promise<string>) => {
    setNote('Waiting for the Android app…');
    what().then(setNote, (e: unknown) => setNote(e instanceof Error ? e.message : 'Something went wrong.'));
  };
  const st = s?.status ?? null;
  return (
    <section class="card setcard" aria-labelledby="android-h" data-testid="android-app">
      <h2 id="android-h" class="eyebrow ehead"><HeadIcon f="setup" />Android App</h2>
      {s ? (
        <>
          <SetRow
            icon={PHONE}
            tone="icon--accent"
            title="Connected"
            sub={st ? `Android app ${st.shell} · ${HC_TEXT[st.hc] ?? st.hc}` : 'Waiting for its first message'}
            testid="android-status"
          />
          {st && st.hc === 'available' && (
            <SetRow
              icon="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z"
              tone="tone-teal"
              title="Health Connect access"
              sub={`${st.granted.length} of ${st.asked} data types allowed · older than 30 days: ${st.history ? 'yes' : 'no'}`}
              testid="android-access"
            />
          )}
          <div class="setcard__actions">
            <button type="button" class="btn btn--small" data-testid="android-ping" onClick={() => run(async () => `Answered in ${await pingShell()} ms.`)}>Test the link</button>
            <button type="button" class="btn btn--small" data-testid="android-refresh" onClick={() => run(async () => { await refreshShellStatus(); return 'Status updated.'; })}>Refresh</button>
            <button type="button" class="btn btn--small" data-testid="android-ask" onClick={() => run(async () => `${(await askShellForAccess()).length} data types allowed.`)}>Ask for access</button>
          </div>
          {note && <p class="small" role="status" data-testid="android-note">{note}</p>}
        </>
      ) : (
        <p class="small" data-testid="android-refused">A link from {refused} was refused: it is not this site or the Android app.</p>
      )}
    </section>
  );
}

/** You (1.10.0-alpha.30; Today › Settings before): your data, setup, this device and install. The warnings are in Inbox. */
export function SettingsTab() {
  const persist = PERSIST_TEXT[persistState.value];
  const ps = packState.value;
  const packText =
    ps.status === 'ready'
      ? `${ps.pack} · ${ps.counts.ingredients} ingredients · ${ps.counts.ledgerQualifying} qualifying sources`
      : ps.status === 'loading'
        ? 'Loading…'
        : ps.status === 'error'
          ? `Not loaded: ${ps.message}`
          : 'Not built yet';
  return (
    <>
      <section class="card setcard" aria-labelledby="yourdata-h" data-testid="your-data">
        <h2 id="yourdata-h" class="eyebrow ehead"><HeadIcon f="setup" />Your Data</h2>
        <SetRow icon={ICON.person} tone="tone-teal" title="Profile & inputs" sub="Name, birth date, body, DEXA, usual diet" href="#/markers/profile" />
        <SetRow icon="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" tone="icon--accent" title="Inputs: what is due" sub="When each source was last updated" href="#/markers/inputs" />
        <SetRow icon="M12 16V4M7 9l5-5 5 5M4 20h16" tone="tone-sleep" title="Import a file" sub="Withings, Polar, lab CSV, old dashboards" href="#/markers/import" />
        <SetRow icon="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v12M7 8l5-5 5 5" tone="icon--accent" title="Share a summary" sub="A PDF for your coach or medical staff, made on this phone" href="#/you/share" testid="share-link" />
      </section>
      {hasLifestyle() && (
        <section class="card setcard" aria-labelledby="playbook-h" data-testid="you-playbook">
          <h2 id="playbook-h" class="eyebrow ehead"><HeadIcon f="actions" />Your Playbook</h2>
          <SetRow icon="M4 6h16M4 12h10M4 18h6" tone="icon--accent" title="Your two goals" sub="They set the order of your Playbook" href="#/you/goals" testid="you-goals" />
          <SetRow icon="M12 3l7 3v6c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6z" tone="tone-teal" title="Safety check" sub="Six questions; kept on this phone" href="#/you/safety" testid="you-safety" />
          <SetRow icon="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" tone="icon--accent" title="Habits check" sub="7 questions, once a month" href="#/inbox/habits" testid="you-habits" />
          <SetRow icon="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" tone="tone-sleep" title="Monthly check-in" sub="How you’ve been: 5 questions" href="#/inbox/checkin" testid="you-checkin" />
        </section>
      )}
      <SetupCard />
      <YourAppCard />
      <section class="card setcard" aria-labelledby="device-h">
        <h2 id="device-h" class="eyebrow ehead"><HeadIcon f="setup" />This Device</h2>
        <SetRow icon={ALERT_ICON.backup} tone="icon--accent" title="Data & backup" sub="Backup and restore, appearance, data pack, opening animation" href="#/today/data" testid="data-link" />
      </section>
      <AndroidAppCard />
      <section class="card setcard" aria-labelledby="setup-h">
        <h2 id="setup-h" class="eyebrow ehead"><HeadIcon f="setup" />Setup</h2>
        <div class="rows">
          <div class="row">
            <span class="label">Works offline</span>
            <span class={`pill ${offlineReady.value ? 'pill--ok' : 'pill--warn'}`}>{offlineReady.value ? 'Ready' : 'Not yet'}</span>
          </div>
          <div class="row">
            <span class="label">Your data on this device</span>
            <span class={`pill ${persist[1]}`}>{persist[0]}</span>
          </div>
          {storageEstimate.value && (
            <div class="row">
              <span class="label">Storage used</span>
              <span class="value">{storageEstimate.value.usageMb} MB</span>
            </div>
          )}
          <div class="row">
            <span class="label">Data pack</span>
            <span class="value value--wrap" data-testid="pack-status">{packText}</span>
          </div>
          <div class="row">
            <span class="label">App version</span>
            <span class="value" data-testid="app-version">
              {__APP_VERSION__}
              {import.meta.env.MODE === 'staging' ? ' · staging' : ''}
            </span>
          </div>
        </div>
        <Credit where="row" />
      </section>
      {!isStandalone.value && (
        <section class="card setcard" aria-labelledby="install-h" data-testid="install">
          <h2 id="install-h" class="fcard__title"><Icon d="M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2" size={20} class="icon--accent" />Install the App</h2>
          {isIOS ? (
            <p>Tap <b>Share</b>, then <b>Add to Home Screen</b>. Installed, the app opens offline and the phone is far less likely to clear your data.</p>
          ) : canPromptInstall.value ? (
            <button class="btn btn--primary" onClick={() => void promptInstall()}>Install</button>
          ) : (
            <p>Use the browser menu and choose Install app or Add to Home screen. Installed, it opens offline and the phone is far less likely to clear your data.</p>
          )}
        </section>
      )}
    </>
  );
}
