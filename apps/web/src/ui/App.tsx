import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { OBJECT_IDS, type ObjectId } from '@flashlight/shared';
import { RESUME_PAGE, discoveries, person, secretNote } from '../content.ts';
import { qrPath } from '../link/qr.ts';
import type { Rect } from '../room/room.ts';
import { get, subscribe, type State } from '../store.ts';

export interface Actions {
  resumeUrl: string;
  touch: boolean;
  focusObject(id: ObjectId): void;
  toggleSound(): void;
  lightsOff(): void;
}

/** Left to right, the way the room reads. */
const TAB_ORDER: ObjectId[] = ['poster', 'monitor', 'chess', 'drawer'];
const external = (url: string) => (url.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {});
const useStore = () => useSyncExternalStore(subscribe, get);
const linkFor = (id: ObjectId, resumeUrl: string) => (discoveries[id].link === RESUME_PAGE ? resumeUrl : discoveries[id].link);

export function App(actions: Actions) {
  const s = useStore();
  return (
    <>
      <a className="resume plate" href={actions.resumeUrl}>Just show me the resume</a>
      <Invitation s={s} touch={actions.touch} />
      <nav aria-label="Things in the room">{s.rects && TAB_ORDER.map((id) => <Hotspot key={id} id={id} s={s} actions={actions} />)}</nav>
      {s.caption && s.rects && <Caption key={s.caption} id={s.caption} rect={s.rects[s.caption]} resumeUrl={actions.resumeUrl} />}
      {s.phase === 'lit' && <Credits {...actions} covered={s.caption !== null} />}
      <footer>
        {s.phase !== 'lit' && (
          <p className="dots plate" aria-label={`${s.found.length} of ${OBJECT_IDS.length} found`} role="img">
            {OBJECT_IDS.map((id, i) => <i key={id} className={i < s.found.length ? 'on' : ''} />)}
          </p>
        )}
        <button className="sound plate" aria-pressed={s.sound} onClick={actions.toggleSound}>Sound {s.sound ? 'on' : 'off'}</button>
      </footer>
      <p className="notice plate" role="status" data-show={s.notice !== ''}>{s.notice}</p>
      <p className="sr" aria-live="polite">{announcement(s)}</p>
      {__ARTIFACT__ && <p className="preview plate">Preview. The phone flashlight only works on the live site.</p>}
    </>
  );
}

function announcement(s: State): string {
  if (s.phase === 'lit') return `All four found. The lights are on. ${person.name}, ${person.role}.`;
  if (s.caption === 'secret') return `You found a hidden note. ${secretNote}`;
  const last = s.found[s.found.length - 1];
  return last ? `Found ${discoveries[last].title}. ${discoveries[last].text} ${s.found.length} of ${OBJECT_IDS.length} found.` : '';
}

/** One line, and the code once the relay is ready. It steps aside as soon as someone starts exploring. */
function Invitation({ s, touch }: { s: State; touch: boolean }) {
  const code = useMemo(() => (s.torchUrl ? qrPath(s.torchUrl) : null), [s.torchUrl]);
  if (s.phase !== 'dark' || s.link === 'lit') return null;
  const showCode = !touch && code && (s.link === 'ready' || s.link === 'lost');
  const line = touch ? 'Drag a finger to look around' : s.link === 'joined' ? 'Now tap “Turn on flashlight” on your phone'
    : showCode ? 'Point your phone here.' : 'Move your mouse to look around';
  const aside = s.moved || s.found.length > 0;
  if (aside && !showCode && s.link !== 'joined') return null;
  return (
    <section className="invitation" data-aside={aside}>
      {showCode && (
        <svg className="code" viewBox={`-3 -3 ${code.size + 6} ${code.size + 6}`} role="img" aria-label="QR code that turns your phone into the flashlight" data-url={s.torchUrl}>
          <rect x="-3" y="-3" width={code.size + 6} height={code.size + 6} /><path d={code.path} />
        </svg>
      )}
      <p className="line">{line}</p>
      {showCode && !aside && <p className="or">or move your mouse to look around</p>}
    </section>
  );
}

/** Invisible until focused. Lets Tab reach each object and Enter open its link. */
function Hotspot({ id, s, actions }: { id: ObjectId; s: State; actions: Actions }) {
  const [again, setAgain] = useState(0);
  const r = s.rects![id], d = discoveries[id], found = s.found.includes(id);
  const url = linkFor(id, actions.resumeUrl);
  const props = {
    className: 'hotspot', 'data-id': id, style: { left: r.x, top: r.y, width: r.w, height: r.h },
    onFocus: (e: { currentTarget: Element }) => { if (e.currentTarget.matches(':focus-visible')) actions.focusObject(id); },
    'aria-label': found ? `${d.object}. ${d.title}. ${d.text}${url ? ` ${d.linkLabel}.` : ''}` : `${d.object}, not lit yet`,
  };
  if (url) return <a {...props} href={url} {...external(url)} />;
  return <><button {...props} onClick={() => { actions.focusObject(id); setAgain((n) => n + 1); }} /><span className="sr" role="status" key={again}>{again && found ? d.text : ''}</span></>;
}

function Caption({ id, rect, resumeUrl }: { id: ObjectId | 'secret'; rect: Rect; resumeUrl: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, { offsetWidth: w, offsetHeight: h } = el, gap = 20, edge = 20;
    const put = (left: number, top: number) => { el.style.left = `${left}px`; el.style.top = `${top}px`; };
    if (innerWidth < 700) { el.style.left = el.style.top = ''; return; } // the stylesheet pins it to the bottom
    const clampY = (y: number) => Math.min(innerHeight - h - 70, Math.max(70, y));
    const middle = clampY(rect.y + rect.h / 2 - h / 2);
    const right = rect.x + rect.w + gap, left = rect.x - w - gap;
    if (right + w < innerWidth - edge) put(right, middle);
    else if (left > edge) put(left, middle);
    else put(Math.max(edge, Math.min(innerWidth - w - edge, rect.x)), clampY(rect.y + rect.h + gap));
  }, [rect]);
  const secret = id === 'secret';
  const url = secret ? '' : linkFor(id, resumeUrl);
  return (
    <div className="caption plate" ref={ref} data-id={id}>
      {secret ? <p>{secretNote}</p> : (
        <>
          <h2>{discoveries[id].title}</h2>
          <p>{discoveries[id].text}</p>
          {url && <a href={url} {...external(url)}>{discoveries[id].linkLabel}</a>}
        </>
      )}
    </div>
  );
}

function Credits({ resumeUrl, lightsOff, covered }: Actions & { covered: boolean }) {
  return (
    <section className="credits" data-covered={covered}>
      <h1>{person.name}</h1>
      <p>{person.role}</p>
      <ul>
        {person.email && <li><a href={`mailto:${person.email}`}>Email</a></li>}
        {person.github && <li><a href={person.github} {...external(person.github)}>GitHub</a></li>}
        {person.linkedin && <li><a href={person.linkedin} {...external(person.linkedin)}>LinkedIn</a></li>}
        <li><a href={resumeUrl}>Resume</a></li>
      </ul>
      <button onClick={lightsOff}>Switch the lights off</button>
    </section>
  );
}
