"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import Link from 'next/link';
import { makeSyntheticDataset, matchesSynthetic, snapshotHash, type DatasetChoice, type Snapshot, type TextFilters } from '../../lib/explorer/dataset';
import { EMPTY_FILTERS, filterGraph, history, measurements, scopeGraph, timelineDays, type Filters, type Scope } from '../../lib/explorer/graph';
import { DEFAULT_VIEW, INVESTIGATION_STORAGE, digest, makeInvestigation, readPackage, scopedExports, sizeFor, validInvestigation,
  type Investigation, type InvestigationState, type ViewConfig } from '../../lib/explorer/investigations';
import { METHODS, runMethod, type MethodId, type MethodRun } from '../../lib/explorer/methods';
import { COMPARE, EARLIER_DAY, GROUP, GUIDE_URL, LATER_DAY, METHODOLOGY_URL, OTHER_SUBJECT, RESEARCH_QUESTION, type StageId } from '../../lib/explorer/guided-investigation';
import { MeasurementPanel, ResearchControls, Timeline } from './controls';
import { QuestionField, nodeLabel } from './field';
import { GuidedInvestigation, GuideReturn } from './guided';
import { Inspector, QuestionComparison, QuestionTable } from './inspector';
import { MethodResults, SimilarityPairs, resultLabel } from './method-results';
import styles from './explorer.module.css';

type Loaded = { key: string; snapshot: Snapshot; matchIds: string[] | null };
type MethodRuns = Partial<Record<MethodId, MethodRun>>;
const NO_RESULTS: MethodRuns = {};
const tabs = ['Measurements', 'Compare questions', 'Laboratory', 'Save & export'] as const;
type Tab = typeof tabs[number];

function focusSection(id: string) {
  const heading = document.getElementById(id);
  heading?.focus({ preventScroll: true });
  heading?.scrollIntoView({ block: 'start' });
}

export function Explorer({ initialChoice, guided }: { initialChoice: DatasetChoice; guided: boolean }) {
  const [state, setState] = useState<InvestigationState>({ choice: initialChoice, filters: EMPTY_FILTERS, day: '', compareDay: '',
    selected: [], scope: { kind: 'all' }, view: DEFAULT_VIEW, method: 'topology', parameters: {} });
  const { choice, filters, day, compareDay, selected, scope, view, method, parameters } = state;
  const [loaded, setLoaded] = useState<Loaded>();
  const [failure, setFailure] = useState<{ key: string; message: string }>();
  const [refresh, setRefresh] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const [display, setDisplay] = useState<'field' | 'table'>('field');
  const [tab, setTab] = useState<Tab>('Measurements');
  const [runs, setRuns] = useState<{ key: string; results: MethodRuns }>();
  const [saved, setSaved] = useState<Investigation[]>([]);
  const [question, setQuestion] = useState(guided ? RESEARCH_QUESTION : '');
  const [notes, setNotes] = useState('');
  const [stage, setStage] = useState<StageId | null>(guided ? 'observe' : null);
  const [message, setMessage] = useState('');
  const [restoring, setRestoring] = useState<Investigation | null>(null);
  const [working, setWorking] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const { search, attribute, attributeMode, attributeValue } = filters;
  const textFilters = useMemo<TextFilters>(() => ({ search, attribute, attributeMode, attributeValue }), [search, attribute, attributeMode, attributeValue]);
  const publicSearch = choice === 'public' ? JSON.stringify(textFilters) : '';
  const loadKey = `${choice}:${refresh}:${publicSearch}`;

  useEffect(() => {
    const abort = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const size = sizeFor(choice);
        let snapshot: Snapshot, matchIds: string[] | null;
        if (size) {
          const dataset = makeSyntheticDataset(size);
          snapshot = { dataset, hash: await snapshotHash(dataset) };
          matchIds = null;
        } else {
          const response = await fetch('/api/research-explorer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: publicSearch, signal: abort.signal, cache: 'no-store' });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || 'The public snapshot is unavailable.');
          snapshot = { dataset: result.dataset, hash: result.hash };
          matchIds = result.matchIds;
        }
        if (!abort.signal.aborted) {
          setFailure(undefined);
          setLoaded(previous => ({ key: loadKey, snapshot: previous?.snapshot.hash === snapshot.hash ? previous.snapshot : snapshot, matchIds }));
        }
      } catch (error) {
        if (!abort.signal.aborted) setFailure({ key: loadKey, message: error instanceof Error ? error.message : 'The dataset could not be opened.' });
      }
    }, publicSearch ? 225 : 0);
    return () => { abort.abort(); window.clearTimeout(timer); };
  }, [choice, publicSearch, loadKey]);

  useEffect(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(INVESTIGATION_STORAGE) ?? '[]');
      if (Array.isArray(value)) setSaved(value.filter(validInvestigation));
    } catch { setMessage('Local investigations could not be read. Portable synthetic packages can still be opened.'); }
  }, []);

  const snapshot = loaded?.snapshot.dataset.id === choice ? loaded.snapshot : undefined;
  const dataset = snapshot?.dataset;
  const ready = loaded?.key === loadKey && Boolean(dataset);
  const byId = useMemo(() => new Map(dataset?.nodes.map(node => [node.id, node])), [dataset]);
  const days = useMemo(() => dataset ? timelineDays(dataset) : [], [dataset]);
  const latest = useMemo(() => dataset ? history(dataset, '') : null, [dataset]);
  const asOf = useMemo(() => !day ? latest : dataset ? history(dataset, day) : null, [dataset, day, latest]);
  const matches = useMemo(() => {
    if (!dataset) return null;
    if (choice === 'public') return loaded?.matchIds ? new Set(loaded.matchIds) : null;
    return search || attribute ? new Set(dataset.nodes.filter(node => matchesSynthetic(node, textFilters)).map(node => node.id)) : null;
  }, [dataset, choice, search, attribute, textFilters, loaded?.matchIds]);
  const filtered = useMemo(() => asOf ? filterGraph(asOf.graph, filters, matches) : null, [asOf, filters, matches]);
  const field = useMemo(() => filtered ? scopeGraph(filtered, scope, selected) : null, [filtered, scope, selected]);
  const stats = useMemo(() => field ? measurements(field) : null, [field]);
  const collectionStats = useMemo(() => latest ? measurements(latest.graph) : null, [latest]);
  const baseline = useMemo(() => asOf === latest ? collectionStats : asOf ? measurements(asOf.graph) : null, [asOf, latest, collectionStats]);
  const differences = useMemo(() => {
    if (!dataset || !compareDay || !stats) return null;
    const previous = scopeGraph(filterGraph(history(dataset, compareDay).graph, filters, matches), scope, selected);
    const before = { questions: previous.nodes.size, responses: [...previous.nodes.values()].reduce((n, row) => n + row.responses, 0), relationships: previous.edges.length };
    return { before, delta: { questions: stats.questions - before.questions, responses: stats.responses - before.responses, relationships: stats.relationships - before.relationships } };
  }, [dataset, compareDay, stats, filters, matches, scope, selected]);
  const observations = useMemo(() => field ? [...field.nodes.keys()] : [], [field]);
  const cohortKey = useMemo(() => JSON.stringify([snapshot?.hash, day, observations]), [snapshot, day, observations]);
  const activeRuns = runs?.key === cohortKey ? runs.results : NO_RESULTS;
  const result = activeRuns[method];
  const config: (typeof METHODS)[MethodId] = METHODS[method];
  const focusLabel = scope.kind === 'all' ? 'All matching questions' : scope.kind === 'selected' ? 'Selected questions' : scope.kind === 'connections' ? 'Expanded connections' :
    `${scope.kind === 'component' ? 'Connected group' : scope.kind === 'immediate' ? 'Direct network' : 'Extended network'} · ${nodeLabel(scope.id)}`;
  const focusDate = ('id' in scope ? byId.get(scope.id)?.createdAt : null)?.slice(0, 10);

  const setDay = useCallback((value: string) => setState(previous => ({ ...previous, day: value })), []);
  function leaveGuide() {
    setStage(null);
    window.history.replaceState(null, '', '/research-explorer?dataset=synthetic-100');
    focusSection('interactive-field');
  }
  function changeDataset(value: DatasetChoice) {
    if (stage) leaveGuide();
    setState(previous => ({ ...previous, choice: value, filters: EMPTY_FILTERS, day: '', compareDay: '', selected: [], scope: { kind: 'all' } }));
    setActive(null); setRuns(undefined); setMessage(''); setRestoring(null);
  }
  function updateFilter<Key extends keyof Filters>(key: Key, value: Filters[Key]) { setState(previous => ({ ...previous, filters: { ...previous.filters, [key]: value } })); }
  function updateView<Key extends keyof ViewConfig>(key: Key, value: ViewConfig[Key]) { setState(previous => ({ ...previous, view: { ...previous.view, [key]: value } })); }
  function changeScope(value: Scope) { setState(previous => ({ ...previous, scope: value })); }
  function focusNetwork(value: Scope) {
    changeScope(value);
    if (window.matchMedia('(max-width: 1120px)').matches) focusSection('interactive-field');
  }
  function inspectQuestion(id: string) { setActive(id); focusSection('question-inspector'); }
  function openComparison(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault(); setTab('Compare questions'); focusSection('investigation-panel');
  }
  function toggleSelection(id: string) {
    setActive(id);
    setState(previous => ({ ...previous, selected: previous.selected.includes(id) ? previous.selected.filter(item => item !== id) : [...previous.selected, id] }));
  }

  function prepareSimilarity(crossSubject = false) {
    setState(previous => ({ ...previous, filters: EMPTY_FILTERS, day: '', compareDay: '',
      scope: crossSubject ? { kind: 'selected' } : { kind: 'component', id: GROUP },
      selected: crossSubject ? [GROUP, OTHER_SUBJECT] : [GROUP, COMPARE],
      method: 'similarity', parameters: { threshold: crossSubject ? 0.45 : 0.25 },
      view: { ...previous.view, derived: true },
    }));
    setDisplay('field');
    setTab('Laboratory');
    focusSection('investigation-panel');
  }

  function prepareStage(step: StageId) {
    if (step === 'test') { prepareSimilarity(); return; }
    if (step === 'reproduce') { setTab('Save & export'); focusSection('investigation-panel'); return; }
    setState(previous => ({ ...previous, filters: EMPTY_FILTERS,
      day: step === 'measure' ? LATER_DAY : '', compareDay: step === 'measure' ? EARLIER_DAY : '',
      scope: step === 'observe' || step === 'investigate' ? { kind: 'all' } : { kind: 'component', id: GROUP },
      selected: step === 'observe' || step === 'investigate' ? [] : [GROUP, COMPARE],
    }));
    setDisplay('field');
    setActive(step === 'observe' ? null : GROUP);
    if (step === 'question') setTab('Compare questions');
    if (step === 'measure') setTab('Measurements');
    const target = { observe: 'interactive-field', investigate: 'question-inspector', question: 'investigation-panel', measure: 'timeline-heading' }[step];
    focusSection(target);
  }

  function calculate() {
    if (!ready || !dataset || !snapshot || !field) return;
    try {
      const calculated = runMethod(method, dataset, field, parameters, snapshot.hash);
      setRuns({ key: cohortKey, results: { ...activeRuns, [method]: calculated } });
      setMessage(`${calculated.name} completed for ${calculated.inputCount.toLocaleString()} questions.`);
    } catch (error) { setMessage((error as Error).message); }
  }

  useEffect(() => {
    if (!restoring || !ready || !snapshot || !field || !stats) return;
    let current = true;
    async function reproduce(record: Investigation, source: Snapshot, graph: NonNullable<typeof field>, metrics: NonNullable<typeof stats>) {
      if (record.source.hash !== source.hash) throw new RangeError('The dataset snapshot changed. The saved results are available locally; exact reproduction requires the original snapshot.');
      if (JSON.stringify([...graph.nodes.keys()]) !== JSON.stringify(record.observations) || await digest(metrics) !== await digest(record.measurements)) {
        throw new RangeError('The current selection does not reproduce the saved observations and measurements.');
      }
      const results: MethodRuns = {};
      for (const method of record.methods) {
        if (METHODS[method.id].version !== method.version) throw new RangeError('A saved analytical method version is unavailable.');
        const result = runMethod(method.id, source.dataset, graph, method.parameters, source.hash);
        if (await digest(result) !== method.resultHash) throw new RangeError('The method results differ from the saved results.');
        results[method.id] = result;
      }
      if (current) {
        setRuns({ key: cohortKey, results });
        setMessage(`Reproduced the saved selection and measurements.${record.methods.length ? ` Verified ${record.methods.length} saved method ${record.methods.length === 1 ? 'result' : 'results'}.` : ''}`);
      }
    }
    reproduce(restoring, snapshot, field, stats).catch(error => { if (current) setMessage(error.message); }).finally(() => { if (current) setRestoring(null); });
    return () => { current = false; };
  }, [restoring, ready, snapshot, field, stats, cohortKey]);

  async function capture() {
    if (!ready || !snapshot || !field || !stats) throw new Error('Open a dataset before saving or exporting.');
    if (restoring) throw new Error('Wait for the saved investigation to finish reproducing.');
    return makeInvestigation(snapshot, field, state, stats, question.trim(), notes, Object.values(activeRuns));
  }

  async function save() {
    if (!question.trim()) { setMessage('Enter a research question or hypothesis before saving.'); return; }
    setWorking(true);
    try {
      const record = await capture();
      const records = [record, ...saved];
      localStorage.setItem(INVESTIGATION_STORAGE, JSON.stringify(records));
      setSaved(records); setMessage('Investigation saved in this browser.');
    } catch (error) { setMessage(error instanceof DOMException && error.name === 'QuotaExceededError' ? 'Browser storage is full. Export a permitted package to keep a copy.' : (error as Error).message); }
    finally { setWorking(false); }
  }

  function restore(record: Investigation) {
    if (stage && record.state.choice !== 'synthetic-100') leaveGuide();
    setState(record.state); setQuestion(record.question); setNotes(record.notes); setActive(record.state.selected[0] ?? record.observations[0] ?? null);
    setRuns(undefined); setRestoring(record); setMessage('Reproducing the saved investigation…');
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0];
    event.target.value = '';
    if (!selectedFile) return;
    setWorking(true);
    try {
      if (selectedFile.size > 30 * 1024 * 1024) throw new RangeError('This browser accepts investigation packages up to 30 MiB.');
      restore(await readPackage(JSON.parse(await selectedFile.text())));
    } catch (error) { setMessage(error instanceof SyntaxError ? 'This file is not a valid JSON investigation package.' : (error as Error).message); }
    finally { setWorking(false); }
  }

  async function download(format: 'csv' | 'json' | 'graphml' | 'package') {
    setWorking(true);
    try {
      const record = await capture();
      const exports = scopedExports(snapshot!, field!, stats!, record);
      const value = exports[format];
      if (value === null) throw new RangeError('Participant GraphML is unavailable.');
      const body = typeof value === 'string' ? value : JSON.stringify(format === 'json' && choice !== 'public' ? { ...value, analyticalMethods: Object.values(activeRuns) } : value, null, 2);
      const url = URL.createObjectURL(new Blob([body], { type: format === 'csv' ? 'text/csv' : format === 'graphml' ? 'application/graphml+xml' : 'application/json' }));
      const link = document.createElement('a');
      link.href = url; link.download = `question42-${choice}${format === 'package' ? '-investigation.json' : `.${format}`}`;
      link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { setMessage((error as Error).message); }
    finally { setWorking(false); }
  }

  return <main className={styles.explorer}>
    <header className={styles.masthead}>
      <div><h1>Research Explorer</h1><p>Explore recorded questions and connections. Save the selection and methods behind your results.</p></div>
      <div className={styles.source}><strong>{choice === 'public' ? 'Public exchange' : 'Synthetic dataset'}</strong>
        <span>{ready && snapshot ? <><span>{snapshot.dataset.nodes.length.toLocaleString()} questions</span> · <code title={snapshot.hash}>{snapshot.hash.slice(0, 12)}</code></> : 'Snapshot pending'}</span></div>
    </header>
    {stage ? <GuidedInvestigation stage={stage} ready={ready} onStage={setStage} onPrepare={prepareStage}
      onCrossSubject={() => prepareSimilarity(true)} onExit={leaveGuide} /> :
      <div className={styles.guideLinks}>
        <Link className={styles.controlButton} href={GUIDE_URL} target="_blank" rel="noopener" prefetch={false}>Start a guided investigation (new tab)</Link>
        <Link className={styles.textButton} href={METHODOLOGY_URL} prefetch={false}>Research methodology library</Link>
      </div>}
    {choice === 'public' && <p className={styles.sourceNotice}>Public data exports contain aggregate measurements. Individual observations can be inspected here.</p>}
    <div className={styles.workspace}>
      <ResearchControls choice={choice} filters={filters} view={view} onChoice={changeDataset} onFilter={updateFilter} onView={updateView}
        onReset={() => setState(previous => ({ ...previous, filters: EMPTY_FILTERS }))} onRefresh={() => setRefresh(value => value + 1)} />
      <section className={`${styles.panel} ${styles.fieldPanel} ${stage === 'observe' || stage === 'measure' ? styles.guideTarget : ''}`} aria-labelledby="interactive-field">
        <div className={styles.sectionLine}><h2 id="interactive-field" tabIndex={-1}>Question field</h2><div className={styles.segment}>
          <button onClick={() => setDisplay('field')} aria-pressed={display === 'field'}>Network</button><button onClick={() => setDisplay('table')} aria-pressed={display === 'table'}>Table</button>
        </div></div>
        {stage && <GuideReturn />}
        <div className={styles.fieldInfo}>
          <p aria-live="polite"><strong>{focusLabel}</strong>{ready && stats && <span> · {stats.questions.toLocaleString()} questions · {stats.responses.toLocaleString()} responses · {stats.relationships.toLocaleString()} relationships</span>}</p>
          {(scope.kind !== 'all' || selected.length > 0) && <div className={styles.inlineControls}>
            {scope.kind !== 'all' && <button className={styles.controlButton} onClick={() => changeScope({ kind: 'all' })}>Show all matches</button>}
            {selected.length > 0 && <button className={styles.controlButton} onClick={() => changeScope({ kind: 'selected' })}>Show selected ({selected.length})</button>}
          </div>}
        </div>
        {day && focusDate && focusDate > day && <p className={styles.notice}>The focus question was submitted on {focusDate} UTC. Choose a later date or show all matches for this date.</p>}
        {failure?.key === loadKey ? <p className={styles.notice} role="alert">{failure.message}</p> : !ready ? <p className={styles.loading} role="status">Loading research snapshot…</p> : null}
        {/* Keep the canvas mounted through public searches so the layout and viewport survive. */}
        {dataset && field && <div hidden={!ready}>
          <div hidden={display !== 'field'}><QuestionField dataset={dataset} graph={field} view={view} selected={selected} active={active}
            similarity={activeRuns.similarity?.derived} communities={activeRuns.communities?.communities} focus={focusLabel} onPick={setActive} onLayer={updateView} /></div>
          {display === 'table' && <QuestionTable graph={field} selected={selected} onPick={inspectQuestion} onSelect={toggleSelection} />}
        </div>}
        {ready && display === 'field' && (active ? <div className={styles.selectionCue}>
          <span>Selected {nodeLabel(active)}</span><a className={styles.textButton} href="#question-inspector" onClick={event => { event.preventDefault(); focusSection('question-inspector'); }}>Inspect {nodeLabel(active)}</a>
        </div> : field?.nodes.size ? <p className={styles.fieldHint}>Select a dot to inspect a question, or switch to the table.</p> : null)}
        {ready && asOf && <Timeline days={days} day={day} compareDay={compareDay} differences={differences} unavailable={asOf.unavailable} onDay={setDay}
          onCompare={value => setState(previous => ({ ...previous, compareDay: value }))} />}
      </section>
      {ready && asOf ? <Inspector node={active ? byId.get(active) : undefined} graph={asOf.graph} cutoff={asOf.cutoff} selected={selected} scope={scope} guided={stage !== null} highlighted={stage === 'investigate'} onPick={inspectQuestion} onSelect={toggleSelection} onScope={focusNetwork} onCompare={openComparison} /> :
        <section className={styles.panel}><h2>Question inspector</h2><p className={styles.help}>Open an observation after the snapshot loads.</p></section>}
    </div>
    <section className={`${styles.panel} ${styles.investigation} ${stage === 'question' || stage === 'test' || stage === 'reproduce' ? styles.guideTarget : ''}`} aria-labelledby="investigation-panel">
      <div className={styles.sectionLine}><h2 id="investigation-panel" tabIndex={-1}>Investigation</h2>
        <div className={styles.segment} aria-label="Investigation views">{tabs.map(name => <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}{name === 'Compare questions' && selected.length > 0 ? ` (${selected.length})` : ''}</button>)}</div>
      </div>
      {stage && <GuideReturn />}
      {message && <p className={styles.notice} role="status">{message}</p>}
      {tab === 'Measurements' && ready && stats && baseline && collectionStats && <>
        <MeasurementPanel stats={stats} baseline={baseline} />
        <details><summary>Measure the entire collection</summary><MeasurementPanel stats={collectionStats} baseline={collectionStats} full /></details>
      </>}
      {tab === 'Compare questions' && ready && asOf && <QuestionComparison selected={selected} observations={byId} graph={asOf.graph} cutoff={asOf.cutoff} onPick={inspectQuestion} onSelect={toggleSelection} onScope={value => {
        changeScope(value); setDisplay('field'); focusSection('interactive-field');
      }} />}
      {tab === 'Laboratory' && <>
        <div className={styles.labGrid}>
          <div>
            <label>Analytical method<select value={method} onChange={e => setState(previous => ({ ...previous, method: e.target.value as MethodId, parameters: {} }))}>
              {Object.entries(METHODS).map(([id, item]) => <option key={id} value={id} disabled={id === 'similarity' && choice === 'public'}>{item.name}</option>)}
            </select></label>
            {config.parameters.map(parameter => <label key={parameter.name}>{parameter.label}<input type="number" min={parameter.min} max={parameter.max} step={parameter.step}
              value={parameters[parameter.name] ?? parameter.initial} onChange={e => { const value = e.target.valueAsNumber;
                if (Number.isFinite(value)) setState(previous => ({ ...previous, parameters: { ...previous.parameters, [parameter.name]: value } })); }} /></label>)}
            <button className={styles.primaryButton} disabled={!ready || Boolean(restoring) || (method === 'similarity' && choice === 'public')} onClick={calculate}>Run method</button>
          </div>
          <div>
            <p><strong>Input:</strong> {choice === 'public' ? 'Public exchange' : 'Synthetic dataset'} · {ready ? `${stats?.questions ?? 0} questions` : 'loading questions'}</p>
            <details><summary>Method details</summary><dl className={styles.attributeList}>
              <div><dt>Version</dt><dd>{config.version}</dd></div>
              {ready && snapshot && <div><dt>Snapshot</dt><dd><code title={snapshot.hash}>{snapshot.hash.slice(0, 12)}</code></dd></div>}
              <div><dt>Procedure</dt><dd>{config.procedure}</dd></div><div><dt>Limitations</dt><dd>{config.limitations}</dd></div>
            </dl></details>
          </div>
        </div>
        {choice === 'public' && <p className={styles.help}>Text similarity requires participant authorization and is available on synthetic datasets only.</p>}
        {result && <>
          <div className={styles.sectionLine}><h3>Method results</h3>
            {(Boolean(result.derived?.length) || result.communities) && <a className={styles.textButton} href="#interactive-field" onClick={event => { event.preventDefault(); setDisplay('field'); focusSection('interactive-field'); }}>View layers in field</a>}
          </div>
          {Object.keys(result.parameters).length > 0 && <p className={styles.help}>Parameters used · {Object.entries(result.parameters).map(([key, value]) => `${resultLabel(key)} ${value}`).join(' · ')}</p>}
          <MethodResults summary={result.summary} />
          {result.derived && field && <SimilarityPairs pairs={result.derived} recorded={field.edges} />}
        </>}
      </>}
      {tab === 'Save & export' && <div className={styles.saveGrid}>
        <div><label>Research question or hypothesis<input value={question} maxLength={400} onChange={e => setQuestion(e.target.value)} /></label>
          <label>Investigation notes<textarea rows={4} maxLength={5000} value={notes} onChange={e => setNotes(e.target.value)} /></label>
          <div className={styles.inlineControls}><button className={styles.primaryButton} disabled={working || !ready || Boolean(restoring)} onClick={save}>Save investigation</button>
            <button className={styles.controlButton} disabled={working} onClick={() => file.current?.click()}>Open investigation package</button><input ref={file} hidden accept=".json,application/json" type="file" onChange={importFile} /></div>
          <h3>Export this selection</h3>
          <div className={styles.inlineControls}>{(['csv', 'json', 'graphml', 'package'] as const).map(format => <button key={format} className={styles.controlButton}
            disabled={working || !ready || Boolean(restoring) || (choice === 'public' && format === 'graphml')} onClick={() => download(format)}>{format === 'package' ? (choice === 'public' ? 'Download aggregate package' : 'Download reproducible package') : format === 'graphml' ? 'GraphML' : format.toUpperCase()}</button>)}</div>
          <p className={styles.help}>{choice === 'public' ? 'Public exports contain aggregates, with no participant content or observation IDs. Reopen live investigations in this browser against the same snapshot.' : 'Synthetic packages include the source data and configuration needed to reproduce this investigation.'}</p>
        </div>
        <div><h3>Saved in this browser</h3>
          {!saved.length ? <p className={styles.help}>No saved investigations yet.</p> : <ul className={styles.savedList}>{saved.map(record => <li key={record.id}>
            <button className={styles.textButton} onClick={() => restore(record)}>{record.question}</button><span className={styles.help}>{record.createdAt.slice(0, 10)} · {record.source.id} · {record.observations.length} observations</span>
            <details><summary>Saved results</summary><p>{record.measurements.questions} questions · {record.measurements.responses} responses · {record.measurements.relationships} relationships</p>
              {record.methods.map(method => <div key={method.id}><strong>{METHODS[method.id].name}</strong><MethodResults summary={method.summary} /></div>)}</details>
          </li>)}</ul>}
        </div>
      </div>}
    </section>
  </main>;
}
