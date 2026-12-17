import { EFT_MARKERS, EFT_TASKS, EMOTION_TYPES, type EftCase, type EftMarker, type EmotionType } from './types';
import type { EftWork, Work } from './storage';
import { Box, ChoiceSort, Choose, None, Piece, SortModel, SortView, Text, type StepProps, type T } from './parts';

/** The EFT case's own steps (Greenberg & Goldman, 2007): markers, kinds of emotion, core pain, task plan. */
export function EftStep(props: StepProps<EftCase>) {
  const { step, c, t, work, setWork } = props;
  const e = work.eft;
  const setEft = (patch: Partial<EftWork>) => setWork((w) => ({ ...w, eft: { ...w.eft, ...patch } }));
  switch (step) {
    case 'markers': {
      const f = t.steps.markers;
      return (
        <>
          <p>{f.intro}</p>
          <ChoiceSort items={c.moments} options={EFT_MARKERS} labelOf={(k) => t.markers[k].label} hintOf={(k) => t.markers[k].hint}
            value={e.markers} gridHeading={f.gridHeading} empty={f.empty}
            onChoose={(id, k: EftMarker) => setWork((w) => ({ ...w, eft: { ...w.eft, markers: { ...w.eft.markers, [id]: k } } }))} />
        </>
      );
    }
    case 'emotions': {
      const f = t.steps.emotions;
      return (
        <>
          <p>{f.intro}</p>
          <ChoiceSort items={c.emotions} options={EMOTION_TYPES} labelOf={(k) => t.emotionTypes[k].label} hintOf={(k) => t.emotionTypes[k].hint}
            value={e.emotions} gridHeading={f.gridHeading} empty={f.empty}
            onChoose={(id, k: EmotionType) => setWork((w) => ({ ...w, eft: { ...w.eft, emotions: { ...w.eft.emotions, [id]: k } } }))} />
        </>
      );
    }
    case 'pain': {
      const f = t.steps.pain;
      return (
        <>
          <p>{f.intro}</p>
          <Box rows={2} label={f.core} hint={f.coreHint} value={e.core} onChange={(v) => setEft({ core: v })} />
          <Box label={f.scheme} value={e.scheme} onChange={(v) => setEft({ scheme: v })} />
          <Box rows={2} label={f.need} value={e.need} onChange={(v) => setEft({ need: v })} />
          <Box rows={2} label={f.interrupt} hint={f.interruptHint} value={e.interrupt} onChange={(v) => setEft({ interrupt: v })} />
        </>
      );
    }
    case 'tasks': {
      const f = t.steps.tasks;
      const setTask = (k: number, patch: Partial<EftWork['tasks'][number]>) => setEft({ tasks: e.tasks.map((x, j) => (j === k ? { ...x, ...patch } : x)) });
      return (
        <>
          <p>{f.intro}</p>
          {e.tasks.map((x, k) => {
            const name = (label: string) => `${f.entry(k + 1)}: ${label}`;
            return (
              <fieldset key={k} className="studio-goal">
                <legend>{f.entry(k + 1)}{k === 2 && <span className="muted"> {f.optional}</span>}</legend>
                <Box rows={2} label={f.marker} ariaLabel={name(f.marker)} value={x.marker} onChange={(v) => setTask(k, { marker: v })} />
                <Choose label={f.task} ariaLabel={name(f.task)} value={x.task} options={EFT_TASKS} choose={f.taskChoose}
                  labelOf={(o) => t.eftTasks[o]} onChange={(v) => setTask(k, { task: v })} />
                <Box rows={2} label={f.why} ariaLabel={name(f.why)} value={x.why} onChange={(v) => setTask(k, { why: v })} />
                <Box rows={2} label={f.hold} ariaLabel={name(f.hold)} value={x.hold} onChange={(v) => setTask(k, { hold: v })} />
              </fieldset>
            );
          })}
          <h3>{f.focusHeading}</h3>
          <Box rows={2} label={f.focus} hint={f.focusHint} value={e.focus} onChange={(v) => setEft({ focus: v })} />
        </>
      );
    }
    default:
      return null;
  }
}

/** R's work as the student wrote it, beside the model and on paper. */
export function EftWorkView({ c, t, work }: { c: EftCase; t: T; work: Work }) {
  const m = t.eft.model;
  const e = work.eft;
  const problems = work.problems.filter((p) => p.trim());
  const tasks = e.tasks.filter((x) => x.marker.trim() || x.why.trim() || x.hold.trim() || x.task);
  return (
    <>
      <h4>{m.problems}</h4>
      {problems.length ? <ul>{problems.map((p, k) => <li key={k} className="studio-answer">{p}</li>)}</ul> : <None t={t} />}
      <h4>{m.markers}</h4>
      <SortView items={c.moments} options={EFT_MARKERS} labelOf={(k) => t.markers[k].label} value={e.markers} t={t} />
      <h4>{m.emotions}</h4>
      <SortView items={c.emotions} options={EMOTION_TYPES} labelOf={(k) => t.emotionTypes[k].label} value={e.emotions} t={t} />
      <Piece label={m.core} text={e.core} t={t} />
      <Piece label={m.scheme} text={e.scheme} t={t} />
      <Piece label={m.need} text={e.need} t={t} />
      <Piece label={m.interrupt} text={e.interrupt} t={t} />
      <h4>{m.tasks}</h4>
      {tasks.length ? (
        <ol className="studio-goals">
          {tasks.map((x, k) => (
            <li key={k}>
              <p className="studio-answer">{x.marker.trim() || t.steps.review.noAnswer}</p>
              <p className="muted">{m.task}: {x.task ? t.eftTasks[x.task] : t.steps.review.noAnswer}</p>
              {x.why.trim() && <p>{m.why}: {x.why}</p>}
              {x.hold.trim() && <p>{m.hold}: {x.hold}</p>}
            </li>
          ))}
        </ol>
      ) : <None t={t} />}
      <Piece sub label={m.focus} text={e.focus} t={t} />
      <h4>{m.opening}</h4>
      {work.opening.trim() ? <blockquote className="warmup-reply"><p>{work.opening}</p></blockquote> : <None t={t} />}
      <Piece label={m.revisedLine} text={work.revisedLine} t={t} />
      <Piece label={m.revisedGoal} text={work.revisedGoal} t={t} />
    </>
  );
}

export function EftModelView({ c, t, work }: { c: EftCase; t: T; work: Work }) {
  const m = t.eft.model;
  const x = c.model;
  return (
    <>
      <p className="studio-model-note">{t.steps.review.modelNote}</p>
      <h4>{m.problems}</h4>
      <ul>{x.problems.map((p) => <li key={p}>{p}</li>)}</ul>
      <h4>{m.markers}</h4>
      <SortModel items={c.moments} options={EFT_MARKERS} labelOf={(k) => t.markers[k].label} model={(i) => c.moments.find((y) => y.id === i.id)!.marker} value={work.eft.markers} t={t} />
      <h4>{m.emotions}</h4>
      <SortModel items={c.emotions} options={EMOTION_TYPES} labelOf={(k) => t.emotionTypes[k].label} model={(i) => c.emotions.find((y) => y.id === i.id)!.type} value={work.eft.emotions} t={t} />
      <Text h={m.core}>{x.core}</Text>
      <Text h={m.scheme}>{x.scheme}</Text>
      <Text h={m.need}>{x.need}</Text>
      <Text h={m.interrupt}>{x.interrupt}</Text>
      <h4>{m.tasks}</h4>
      <ol className="studio-goals">
        {x.tasks.map((g) => (
          <li key={g.marker}>
            <p>{g.marker}</p>
            <p className="muted">{m.task}: {t.eftTasks[g.task]}</p>
            <p>{m.why}: {g.why}</p>
            <p>{m.hold}: {g.hold}</p>
          </li>
        ))}
      </ol>
      <Text sub h={m.focus}>{x.focus}</Text>
      <h4>{m.opening}</h4>
      <blockquote className="warmup-reply"><p>{x.opening}</p></blockquote>
      <Text h={m.revisedLine}>{x.revisedLine}</Text>
      <Text h={m.revisedGoal}>{x.revisedGoal}</Text>
    </>
  );
}
