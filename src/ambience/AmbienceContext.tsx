import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useT } from '../i18n';
import { createDefaultController, type AmbienceController } from './controller';
import { soundBelongsOn, stageFromPath } from './routes';
import { MAX_VOLUME, SCENE_IDS } from './scenes';
import type { AmbienceState } from './types';

interface Handle { state: AmbienceState; controller: AmbienceController }

/** With no provider (most unit tests, and anything rendered outside the app) there is simply no sound and no button. */
const OFF_STATE: AmbienceState = {
  prefs: { on: false, scene: null, volume: 0, hintSeen: true }, scene: 'room', playing: false, loading: false, failed: false, visible: false, resumable: false, showHint: false,
};
const NOOP: AmbienceController = {
  getState: () => OFF_STATE, subscribe: () => () => {}, attach: () => () => {}, setContext() {}, toggle() {}, setScene() {}, setVolume() {}, dismissHint() {}, chime() {}, dispose() {},
};
const Ctx = createContext<Handle>({ state: OFF_STATE, controller: NOOP });

export const useAmbience = () => useContext(Ctx);

export function AmbienceProvider({ children, controller: injected }: { children: ReactNode; controller?: AmbienceController }) {
  const controller = useMemo(() => injected ?? createDefaultController(), [injected]);
  const { pathname } = useLocation();
  const { status } = useAuth();
  const visible = soundBelongsOn(pathname, status);
  const stage = stageFromPath(pathname);
  useEffect(() => controller.attach(), [controller]);
  // Before the first paint, so the button is there (or not) from the first frame.
  useLayoutEffect(() => { controller.setContext({ visible, stage }); }, [controller, visible, stage]);
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  const value = useMemo(() => ({ state, controller }), [state, controller]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const ICON = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false } as const;
const SoundIcon = ({ playing }: { playing: boolean }) => (
  <svg {...ICON}><path d="M4 9v6h4l5 4V5L8 9H4z" />{playing ? <><path d="M16.5 8.5a5 5 0 0 1 0 7" /><path d="M19 6a8.5 8.5 0 0 1 0 12" /></> : <path d="M17 9l5 6M22 9l-5 6" />}</svg>
);
const ChevronIcon = ({ open }: { open: boolean }) => <svg {...ICON}><path d={open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg>;

/** The sound button in the page header, its settings panel, and the one-time hint. Renders nothing on pages without sound. */
export function AmbienceControl({ hintBlocked = false }: { hintBlocked?: boolean }) {
  const { state, controller } = useAmbience();
  const t = useT().ambience;
  const [open, setOpen] = useState(false);
  const optionsRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const resumeId = useId();
  if (!state.visible) return null;

  const on = state.playing || state.loading;
  const hint = state.showHint && !hintBlocked;
  const pct = Math.round((state.prefs.volume / MAX_VOLUME) * 100);
  const closePanel = () => { setOpen(false); optionsRef.current?.focus(); };

  return (
    <div
      className={open || hint ? 'ambience expanded' : 'ambience'}
      // Esc closes the panel from anywhere in the control, and is marked handled so it does not also end focus mode.
      onKeyDown={(e) => { if (open && e.key === 'Escape') { e.preventDefault(); closePanel(); } }}
    >
      <button
        type="button" className="btn ambience-btn" aria-pressed={on}
        aria-describedby={state.resumable ? resumeId : undefined}
        onClick={() => controller.toggle()}
      >
        <SoundIcon playing={on} />
        <span>{t.label}</span>
      </button>
      <button
        ref={optionsRef} type="button" className="btn ambience-options" aria-expanded={open} aria-controls={panelId} aria-label={t.options}
        onClick={() => { setOpen((o) => !o); if (!state.prefs.hintSeen) controller.dismissHint(); }}
      >
        <ChevronIcon open={open} />
      </button>
      {state.resumable && <span id={resumeId} className="ambience-resume">{t.resume}</span>}
      {state.failed && <span role="alert" className="ambience-error error">{t.unsupported}</span>}
      {open && (
        <div id={panelId} className="ambience-panel" role="group" aria-label={t.options}>
          {state.scene === 'dawn' ? <p className="ambience-own">{t.prologueMusic}</p> : (
          <fieldset className="ambience-scenes">
            <legend>{t.scenesLegend}</legend>
            {SCENE_IDS.map((id) => (
              <label key={id} className="ambience-scene">
                <input type="radio" name="ambience-scene" value={id} checked={state.scene === id} onChange={() => controller.setScene(id)} />
                <span><strong>{t.scene[id].name}</strong> <span className="muted">{t.scene[id].desc}</span></span>
              </label>
            ))}
          </fieldset>
          )}
          <label className="ambience-volume">
            <span>{t.volume}</span>
            <input
              type="range" min={0} max={MAX_VOLUME} step={0.05} value={state.prefs.volume}
              aria-valuetext={t.volumeValue(pct)}
              onChange={(e) => controller.setVolume(Number(e.target.value))}
            />
          </label>
          <p className="muted ambience-note">{t.note}</p>
        </div>
      )}
      {hint && !open && (
        <div className="ambience-hint">
          <span>{t.hint}</span>
          <button type="button" className="btn" onClick={() => controller.dismissHint()}>{t.hintDismiss}</button>
        </div>
      )}
    </div>
  );
}
