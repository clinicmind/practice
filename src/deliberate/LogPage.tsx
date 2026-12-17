import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Illustration } from '../illustrations/Illustration';
import { useLocale, useT } from '../i18n';
import { usePageMeta } from '../seo/PageMeta';
import { useDeliberate } from './DeliberateContext';
import { clearLog, loadLog, practiceDays, weekSummary } from './log';

/** The student's own record of rounds: when, what, the aim, how hard. This browser only. */
export function LogPage() {
  const s = useT();
  const l = s.deliberate.log;
  const r = s.deliberate.rhythm;
  const { locale } = useLocale();
  const { storage } = useDeliberate();
  const [entries, setEntries] = useState(() => loadLog(storage));
  usePageMeta(`${l.heading} · ${s.appName}`, undefined);
  const week = weekSummary(entries);
  const date = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' });
  return (
    <div className="dp-log">
      <Illustration name="practice-log" className="dp-art" sizes="(min-width: 40rem) 18rem, 70vw" />
      <h1>{l.heading}</h1>
      <p className="muted">{l.privacy}</p>
      {entries.length === 0 ? (
        <p>{l.empty}</p>
      ) : (
        <>
          <p className="lede">{l.week(week.rounds, week.easy, week.stretch, week.tooMuch)}</p>
          <ol className="dp-entries">
            {[...entries].reverse().map((e, i) => (
              <li key={`${e.at}-${i}`}>
                <p className="dp-entry-h">
                  <time dateTime={e.at}>{date.format(new Date(e.at))}</time>
                  <span>{e.title ?? e.module.replace(/-/g, ' ')} · {s.levels[e.level] ?? e.level}</span>
                  <span className={`badge effort-${e.effort}`}>{s.deliberate.effort.options[e.effort].label}</span>
                </p>
                {e.aim && <p className="dp-entry-aim">{e.aim}</p>}
              </li>
            ))}
          </ol>
          <button type="button" className="btn" onClick={() => { if (window.confirm(l.clearConfirm)) { clearLog(storage); setEntries([]); } }}>{l.clear}</button>
        </>
      )}
      <section className="dp-rhythm" aria-labelledby="dp-rhythm-h">
        <h2 id="dp-rhythm-h">{r.heading}</h2>
        <p>{r.body}</p>
        {entries.length > 0 && <p className="dp-rhythm-days">{r.days(practiceDays(entries))}</p>}
        <p className="muted dp-rhythm-source">{r.source}</p>
      </section>
      <p><Link to="/practice">{l.toGuide}</Link> · <Link to="/practice/worksheets">{s.deliberate.worksheets.guideLink}</Link> · <Link to="/practice/inner-game">{s.deliberate.innerGame.guideLink}</Link></p>
    </div>
  );
}
