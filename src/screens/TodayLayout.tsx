import { useEffect } from 'preact/hooks';
import { hasLifestyle } from '../lifestyle/has';
import { setup } from '../setup/setup';
import { cardName } from '../today/focus';
import { chosenLayout, LAYOUT_IDS, LAYOUTS, layoutFor, layoutNow, layoutTop, loadLayout, saveLayout } from '../today/layouts';
import { HeadIcon } from '../ui/head-icons';

/**
 * You › Today's Layout (Opening Today, Option B, board 160; 1.10.0-alpha.65): how Today opens. Four layouts, the one
 * from your answers at the start picked until you choose another. Within a layout you hide cards or move them down in
 * Edit Today; the top stays as it is. The morning card, and anything to do with safety, always comes first.
 */
export function TodayLayout() {
  useEffect(() => {
    void loadLayout();
  }, []);
  const now = layoutNow(setup.value);
  const fromSetup = layoutFor(setup.value);
  return (
    <main class="screen" data-testid="today-layout">
      <a class="backlink" href="#/you">‹ You</a>
      <header class="screen-head">
        <h1>Today’s Layout</h1>
        <p data-testid="layout-from">
          How Today opens. {chosenLayout.value === null ? `Chosen from your answers at the start: ${LAYOUTS[fromSetup].name}.` : `You chose ${LAYOUTS[now].name}; your answers at the start give ${LAYOUTS[fromSetup].name}.`}
        </p>
      </header>
      <div role="radiogroup" aria-label="Today’s layout" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {LAYOUT_IDS.map((id) => {
          const l = LAYOUTS[id];
          const on = id === now;
          return (
            <button key={id} type="button" role="radio" aria-checked={on} class={`card fcard${on ? ' card--info' : ''}`} style={{ textAlign: 'left', display: 'block', width: '100%' }} onClick={() => void saveLayout(id)} data-testid={`layout-pick-${id}`}>
              <span class="fcard__head">
                <b class="fcard__title"><HeadIcon f="setup" />{l.name}</b>
                {on && <span class="small" data-testid={`layout-on-${id}`}>Today opens this way</span>}
              </span>
              <span class="small" style={{ display: 'block' }}>{l.sub}</span>
              <ol class="small" style={{ margin: '8px 0 0', paddingLeft: '20px' }}>
                <li>Your morning card</li>
                {layoutTop(id, hasLifestyle()).map((c) => <li key={c}>{cardName(c)}</li>)}
              </ol>
            </button>
          );
        })}
      </div>
      <section class="card" data-testid="layout-within">
        <h2>Within Your Layout</h2>
        <p class="small">
          Hide a card or move it down; the top of the layout stays as it is. Your morning card, and anything to do with
          safety, always comes first. Today opens with the layout’s top, then your cards in your order.
        </p>
        <a class="btn btn--small btn--outline" href="#/today/focus" data-testid="layout-edit">Hide or Move Cards ›</a>
      </section>
    </main>
  );
}
