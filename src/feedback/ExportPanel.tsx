import { useState } from 'react';
import { useT } from '../i18n';
import type { Course, StudentSummary } from '../supervisor/api';
import { useSupervisorApi } from '../supervisor/SupervisorContext';
import { buildExportCsv, downloadTextFile } from './csv';

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Download this cohort's responses with the supervisor's scores. Warns first. The file is built in this browser and saved
 * to this device; it is never sent to a server or another service.
 */
export function ExportPanel({ students, course }: { students: StudentSummary[]; course: Course }) {
  const s = useT();
  const t = s.feedback.export;
  const api = useSupervisorApi();
  const [phase, setPhase] = useState<'idle' | 'warn' | 'working' | 'done' | 'error'>('idle');

  async function download() {
    setPhase('working');
    try {
      const [attempts, feedback, decisions, decisionFeedback] = await Promise.all([api.listCohortAttempts(), api.listFeedback(), api.listCohortDecisions(), api.listDecisionFeedback()]);
      const csv = buildExportCsv({
        students, attempts, feedback, decisions, decisionFeedback, course,
        labels: { headers: t.headers, typeName: (k) => t.typeNames[k] ?? k, level: (l) => s.levels[l] ?? l, state: (st) => s.feedback.state[st] ?? st, criterionN: s.supervisor.criterionN },
      });
      downloadTextFile(`practice-responses-${today()}.csv`, csv);
      setPhase('done');
    } catch {
      setPhase('error');
    }
  }

  return (
    <div className="export-panel">
      {phase === 'idle' || phase === 'done' || phase === 'error' ? (
        <>
          <button type="button" className="btn" onClick={() => setPhase('warn')}>{t.button}</button>
          {phase === 'done' && <p role="status">{t.done}</p>}
          {phase === 'error' && <p role="alert" className="error">{t.error}</p>}
        </>
      ) : (
        <div role="group" aria-label={t.warningHeading} className="notice">
          <p><strong>{t.warningHeading}</strong></p>
          <p>{t.warning}</p>
          <button type="button" className="btn primary" disabled={phase === 'working'} onClick={() => void download()}>{phase === 'working' ? t.working : t.confirm}</button>{' '}
          <button type="button" className="btn" disabled={phase === 'working'} onClick={() => setPhase('idle')}>{t.cancel}</button>
        </div>
      )}
    </div>
  );
}
