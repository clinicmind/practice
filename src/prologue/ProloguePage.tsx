import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Illustration } from '../illustrations/Illustration';
import { useAmbience } from '../ambience/AmbienceContext';
import { useT } from '../i18n';
import { usePageMeta } from '../seo/PageMeta';
import { usePrologue } from './PrologueContext';
import { NOTE_MAX, savePrologue } from './storage';

const SCREENS = 5;

/**
 * The prologue: pause, M's story, three replies, the supervisor's words, a sentence to oneself.
 * Nothing here is scored. Only the last screen stores anything, and only in this browser.
 */
export function ProloguePage() {
  const s = useT();
  const p = s.prologue;
  const { storage } = usePrologue();
  const navigate = useNavigate();
  const [screen, setScreen] = useState(0);
  const [shown, setShown] = useState(1);
  const [felt, setFelt] = useState<Record<string, boolean>>({});
  const [revealed, setRevealed] = useState(false);
  const [note, setNote] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  usePageMeta(`${p.title} · ${s.appName}`, undefined);

  useEffect(() => {
    // Moving between screens puts the reader at the new heading; arriving on the page does not.
    if (first.current) { first.current = false; return; }
    heading.current?.focus();
  }, [screen]);

  const storyDone = shown >= p.story.lines.length;
  const finish = () => {
    savePrologue({ completedAt: new Date().toISOString(), note }, storage);
    navigate('/');
  };

  return (
    <div className="prologue" data-screen={screen + 1}>
      <div className="prologue-bar">
        <span className="prologue-step">{p.progress(screen + 1, SCREENS)}</span>
        <Link className="prologue-leave" to="/">{p.leave}</Link>
      </div>

      {screen === 0 && (
        <section className="prologue-screen">
          <Illustration name="prologue-voice" className="prologue-art" sizes="(min-width: 40rem) 24rem, 80vw" />
          <h1 ref={heading} tabIndex={-1}>{p.pause.heading}</h1>
          <div className="breath" aria-hidden="true"><span /></div>
          {p.pause.body.map((t) => <p key={t} className="prologue-quiet">{t}</p>)}
          <PrologueMusic />
        </section>
      )}

      {screen === 1 && (
        <section className="prologue-screen">
          <h1 ref={heading} tabIndex={-1}>{p.story.heading}</h1>
          <div className="prologue-story" aria-live="polite">
            {p.story.lines.slice(0, shown).map((t) => <p key={t} className="prologue-line">{t}</p>)}
            {storyDone && <p className="prologue-m"><span className="visually-hidden">{p.story.mLabel}</span><span>{p.story.mSays}</span></p>}
          </div>
          {!storyDone && <button type="button" className="btn" onClick={() => setShown((n) => n + 1)}>{p.story.more}</button>}
        </section>
      )}

      {screen === 2 && (
        <section className="prologue-screen">
          <h1 ref={heading} tabIndex={-1}>{p.replies.heading}</h1>
          <p className="prologue-m">{p.story.mSays}</p>
          <p className="prologue-quiet">{p.replies.intro}</p>
          <ol className="prologue-replies">
            {p.replies.items.map((r, i) => (
              <li key={r.who}>
                <fieldset>
                  <legend><span className="prologue-who">{r.who}</span> <span className="prologue-said">{r.text}</span></legend>
                  <p className="muted">{p.replies.feelPrompt}</p>
                  <div className="prologue-chips">
                    {p.replies.feelings.map((f) => {
                      const k = `${i}:${f}`;
                      return (
                        <label key={f} className={felt[k] ? 'chip on' : 'chip'}>
                          <input type="checkbox" checked={!!felt[k]} onChange={(e) => setFelt((m) => ({ ...m, [k]: e.target.checked }))} />
                          {f}
                        </label>
                      );
                    })}
                  </div>
                  {revealed && <p className="prologue-takeaway"><span className="prologue-takeaway-h">{p.replies.takeawayLabel}</span>{r.takeaway}</p>}
                </fieldset>
              </li>
            ))}
          </ol>
          {revealed ? <p className="prologue-closing">{p.replies.closing}</p> : (
            <button type="button" className="btn" onClick={() => setRevealed(true)}>{p.replies.reveal}</button>
          )}
        </section>
      )}

      {screen === 3 && (
        <section className="prologue-screen">
          <Illustration name="prologue-hero" className="prologue-art" sizes="(min-width: 40rem) 24rem, 80vw" />
          <h1 ref={heading} tabIndex={-1}>{p.weight.heading}</h1>
          <figure className="prologue-words">
            <blockquote>{p.weight.words.map((t) => <p key={t}>{t}</p>)}</blockquote>
            <figcaption>{p.weight.attribution}</figcaption>
          </figure>
        </section>
      )}

      {screen === 4 && (
        <section className="prologue-screen">
          <Illustration name="prologue-letter" className="prologue-art" sizes="(min-width: 40rem) 24rem, 80vw" />
          <h1 ref={heading} tabIndex={-1}>{p.letter.heading}</h1>
          <p className="prologue-quiet">{p.letter.intro}</p>
          <label className="field">
            <span>{p.letter.label}</span>
            <textarea rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <p className="muted">{p.letter.privacy}</p>
        </section>
      )}

      <div className="prologue-nav">
        {screen > 0 && <button type="button" className="btn" onClick={() => setScreen((n) => n - 1)}>{p.back}</button>}
        {screen < SCREENS - 1 && (screen !== 1 || storyDone) && (
          <button type="button" className="btn primary" onClick={() => setScreen((n) => n + 1)}>{p.next}</button>
        )}
        {/* The last screen's way on sits where every other screen's "next" sits. */}
        {screen === SCREENS - 1 && <button type="button" className="btn primary" onClick={finish}>{p.letter.finish}</button>}
      </div>
    </div>
  );
}

/**
 * The offer of music on the first screen. The same switch as the sound button in the header: nothing plays until it is
 * pressed, and on this page the music is always the prologue's own (ambience/scenes.ts sceneFor).
 */
function PrologueMusic() {
  const { state, controller } = useAmbience();
  const p = useT().prologue.pause;
  if (!state.visible || state.failed) return null;
  const on = state.playing || state.loading;
  return (
    <div className="prologue-music">
      <p className="muted">{p.musicNote}</p>
      <button type="button" className="btn" aria-pressed={on} onClick={() => controller.toggle()}>{p.music}</button>
    </div>
  );
}
