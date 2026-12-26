import { useBell } from './Alerts';
import { Avatar, Icon } from './TodayCards';

const LONG_DAY = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * The header of the main screens (navigation blueprint, boards 93, 97 and 103; Phase 5 build 2, 1.10.0-alpha.42):
 * your picture opens You, the title says where you are, search (build 4, 1.10.0-alpha.44) opens Search and ask, the
 * bell opens Inbox. The weekly review button left the header: the review is Today › Week.
 */
export function MainHead({ title, date }: { title: string; date?: boolean }) {
  const bell = useBell();
  const n = bell.lit.length;
  return (
    <>
      <header class="today-head mainhead">
        <a class="avatar-link" href="#/you" aria-label="You: profile and settings" data-testid="avatar">
          <Avatar />
        </a>
        <h1 class="mainhead__t">{title}</h1>
        <div class="head-actions">
          <a class="iconbtn" href="#/search" aria-label="Search your data, markers, foods, supplements and studies" data-testid="search-open">
            <Icon d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4" size={21} />
          </a>
          <a class="iconbtn" href="#/inbox" aria-label={n ? `Inbox: warnings and notifications, ${n} new` : 'Inbox: warnings and notifications'} data-testid="bell">
            <Icon d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" size={21} />
            {n > 0 && <span class="bell-dot" aria-hidden="true" />}
          </a>
        </div>
      </header>
      {date && <p class="mainhead__date" data-testid="today-date">{LONG_DAY(new Date())}</p>}
    </>
  );
}

/** A screen one level down (Today › Briefing): back to where it came from, and where you are. */
export function SubHead({ back, crumb, label }: { back: string; crumb: string; label?: string }) {
  return (
    <header class="subhead subhead--crumb">
      <a class="iconbtn" href={back} aria-label={`Back to ${label ?? crumb.split(' › ')[0]}`} data-testid="sub-back"><Icon d="M15 5l-7 7 7 7" size={22} /></a>
      <span class="small" data-testid="sub-crumb">{crumb}</span>
    </header>
  );
}
