"use client";

import Link from 'next/link';
import { useState } from 'react';
import { METHODOLOGY_URL, RESEARCH_QUESTION, STAGES, STAGE_ORDER, createReferencePackage, type StageId } from '../../lib/explorer/guided-investigation';
import styles from './explorer.module.css';

export function GuideReturn() {
  return <a className={styles.textButton} href="#guided-investigation" onClick={event => {
    event.preventDefault();
    const heading = document.getElementById('guided-investigation');
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  }}>Back to guided investigation</a>;
}

export function GuidedInvestigation({ stage, ready, onStage, onPrepare, onCrossSubject, onExit }: {
  stage: StageId; ready: boolean; onStage: (stage: StageId) => void; onPrepare: (stage: StageId) => void;
  onCrossSubject: () => void; onExit: () => void;
}) {
  const entry = STAGES[stage];
  const index = STAGE_ORDER.indexOf(stage);
  function navigate(nextStage: StageId) {
    onStage(nextStage);
    document.getElementById('guided-stage-title')?.focus({ preventScroll: true });
  }
  return <section className={`${styles.panel} ${styles.guide}`} aria-labelledby="guided-investigation">
    <div className={styles.guideHeading}>
      <div>
        <h2 id="guided-investigation" tabIndex={-1}>Guided Investigation</h2>
        <p className={styles.guideQuestion}>{RESEARCH_QUESTION}</p>
      </div>
      <button type="button" className={styles.controlButton} onClick={onExit}>Continue independently</button>
    </div>
    <p className={styles.help}>Work with 100 generated questions. Reference results below describe the example settings, and your controls remain available for trying other settings.</p>
    <ol className={styles.stageList} aria-label="Investigation stages">
      {STAGE_ORDER.map(id => <li key={id}><button type="button" aria-current={stage === id ? 'step' : undefined}
        className={styles.controlButton} onClick={() => navigate(id)}>{id[0].toUpperCase() + id.slice(1)}</button></li>)}
    </ol>
    <h3 id="guided-stage-title" tabIndex={-1}>{entry.title}</h3>
    <div className={styles.guideActions}>
      <button type="button" className={styles.primaryButton} disabled={!ready} onClick={() => onPrepare(stage)}>{entry.action}</button>
      {stage === 'test' && <button type="button" className={styles.controlButton} disabled={!ready} onClick={onCrossSubject}>Try the garden and transit pair</button>}
    </div>
    <dl className={styles.guideInstructions}>
      <div><dt>What are we trying to discover?</dt><dd>{entry.inquiry}</dd></div>
      <div><dt>What do we do in the Explorer?</dt><dd>{entry.procedure}</dd></div>
      <div><dt>What does the example show?</dt><dd>{entry.observation}</dd></div>
      <div><dt>What question follows?</dt><dd>{entry.next}</dd></div>
    </dl>
    {stage === 'reproduce' && <p className={styles.guideConclusion}><strong>Interpretation.</strong> The fixture shows comparison across recorded category labels, shared wording across topics, and growth in a recorded group. Its templates and generated links leave the question about human convergence open.</p>}
    <div className={styles.guideActions}>
      {index < STAGE_ORDER.length - 1 && <button type="button" className={styles.controlButton} onClick={() => navigate(STAGE_ORDER[index + 1])}>
        Next stage</button>}
      {stage === 'reproduce' && <Link className={styles.textButton} href={METHODOLOGY_URL} target="_blank" rel="noopener">Explore more investigations (new tab)</Link>}
    </div>
  </section>;
}

export function DownloadReferencePackage() {
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  async function download() {
    setWorking(true);
    setMessage('');
    try {
      const reference = await createReferencePackage();
      const url = URL.createObjectURL(new Blob([JSON.stringify(reference, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'question42-convergence-reference.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setMessage('The browser could not prepare the reference package. You can still run and export the investigation in the Explorer.');
    } finally {
      setWorking(false);
    }
  }
  return <><button type="button" className={styles.controlButton} disabled={working} onClick={download}>Download reference package</button>
    {message && <span className={styles.notice} role="status">{message}</span>}</>;
}
