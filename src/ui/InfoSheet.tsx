import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import './info-sheet.css';

/**
 * An ⓘ button and the sheet it opens (1.10.0-alpha.55, design Phase 7 boards 136 and 138): where a card's legend and
 * explanations went, so the card keeps its room for the data. The sheet is the browser's own modal dialog: focus stays
 * in it, and Escape, the Android back gesture, a tap outside and Close all shut it, giving focus back to the ⓘ.
 */
export function InfoButton({ label, title, testid, children }: { label: string; title: string; testid: string; children: ComponentChildren }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const id = `${testid}-h`;
  const open = () => {
    const d = sheet.current;
    if (d && !d.open) d.showModal();
  };
  const close = () => sheet.current?.close();
  return (
    <>
      <button type="button" class="info-b" aria-label={label} aria-haspopup="dialog" onClick={open} data-testid={testid}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6M12 7.4v.2" />
        </svg>
      </button>
      <dialog class="info-sheet" ref={sheet} aria-labelledby={id} onClick={(e) => e.target === sheet.current && close()} data-testid={`${testid}-sheet`}>
        <div class="info-sheet__in">
          <i class="info-sheet__grab" aria-hidden="true" />
          <div class="info-sheet__h">
            <h2 id={id}>{title}</h2>
            <button type="button" class="info-sheet__x" aria-label="Close" onClick={close} data-testid={`${testid}-close`}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}

/** One line of a sheet: a swatch or sample, a name and what it means. */
export function InfoRow({ mark, name, children }: { mark: ComponentChildren; name: string; children: ComponentChildren }) {
  return (
    <li class="info-row">
      <span class="info-row__m" aria-hidden="true">{mark}</span>
      <span><b>{name}</b>{children}</span>
    </li>
  );
}
