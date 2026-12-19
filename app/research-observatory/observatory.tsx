"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { CATEGORIES } from '../../lib/question42';
import { EMPTY_COHORT, SYNTHETIC_RELEASES, UNRECORDED, isActualRelease, cohortParams, parseCohort,
  type Cohort, type OriginalQuestion, type RecordedResponse, type DatasetId, type ActualReleaseId, type summarize, type followUp,
} from '../../lib/observatory/observations';
import type { categorySequence } from '../../lib/observatory/relations';
import { ObservationMap } from './observation-map';
import styles from './observatory.module.css';

const views = ['Corpus', 'Conversation', 'Temporal', 'Comparative', 'Relational'] as const;
type View = typeof views[number];
type Overview = ReturnType<typeof summarize>;
type Page<T> = { items: T[]; total: number; nextOffset: number | null };
type Manifest = { sha256: string; selectionSha256: string; schema: string; activityFrom: string | null; activityThrough: string | null;
  counts: Pick<Overview, 'questions' | 'solutions' | 'responses' | 'withResponses'> };
type Study = { cutoff: string; days: number; cohorts: ReturnType<typeof followUp> };
export type Relations = { nodes: [string, string, number][]; recordedAssociations: number; analytical: ReturnType<typeof categorySequence> };

const number = (value: number) => value.toLocaleString('en-US');
const percentage = (n: number, d: number) => d ? `${(100 * n / d).toFixed(1)}%` : '—';

function resource(release: DatasetId, endpoint: string, filter: Cohort, extras?: Record<string, string>) {
  const params = cohortParams(filter);
  for (const [key, value] of Object.entries(extras ?? {})) params.set(key, value);
  return `/api/observatory/${release}/${endpoint}${params.size ? `?${params}` : ''}`;
}

function useJson<T>(url: string) {
  const [state, setState] = useState<{ url: string; data?: T; error?: string }>();
  useEffect(() => {
    const request = new AbortController();
    fetch(url, { signal: request.signal, cache: 'no-store' }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'The research data could not be loaded.');
      if (!request.signal.aborted) setState({ url, data: body as T });
    }).catch(error => {
      if (!request.signal.aborted) setState({ url, error: error instanceof Error ? error.message : 'Cannot load research data.' });
    });
    return () => request.abort();
  }, [url]);
  return state?.url === url ? state : undefined;
}

function Result<T>({ state, children }: { state?: { data?: T; error?: string }; children: (value: T) => ReactNode }) {
  if (state?.error) return <p role="alert" className={styles.error}>{state.error}</p>;
  if (!state?.data) return <p role="status">Loading the selected observations…</p>;
  return children(state.data);
}

function CohortForm({ initial, onApply, title }: { initial: Cohort; onApply: (value: Cohort) => void; title: string }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const id = useId();
  function update<K extends keyof Cohort>(key: K, value: Cohort[K]) { setForm(previous => ({ ...previous, [key]: value })); }
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try { onApply(parseCohort(cohortParams(form))); setError(''); }
    catch (error) { setError((error as Error).message); }
  }
  return <form onSubmit={apply} aria-labelledby={id}>
    <fieldset>
      <legend id={id}>{title}</legend>
      <div className={styles.filters}>
        <label>Category<select value={form.category} onChange={event => update('category', event.target.value)}>
          <option value="">All categories</option>{[...CATEGORIES, UNRECORDED].map(category => <option key={category}>{category}</option>)}
        </select></label>
        <label>Question submitted from<input type="date" value={form.from} onChange={event => update('from', event.target.value)} /></label>
        <label>Question submitted through<input type="date" value={form.through} onChange={event => update('through', event.target.value)} /></label>
        <label>Proposed solution<select value={form.solution} onChange={event => update('solution', event.target.value as Cohort['solution'])}>
          <option value="any">Any</option><option value="present">Present</option><option value="absent">Absent</option>
        </select></label>
        <label>Search questions and solutions<input type="search" maxLength={200} value={form.search} onChange={event => update('search', event.target.value)} /></label>
      </div>
      <div className={styles.actions}><button className={styles.button} type="submit">Apply {title.toLowerCase()}</button>
        <button className={styles.secondary} type="button" onClick={() => { setForm(EMPTY_COHORT); onApply(EMPTY_COHORT); setError(''); }}>Clear</button>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </fieldset>
  </form>;
}

function PageControls({ label, offset, next, pageSize, change }: { label: string; offset: number; next: number | null; pageSize: number; change: (value: number) => void }) {
  return <nav aria-label={label} className={styles.actions}>
    <button type="button" className={styles.secondary} disabled={offset === 0} onClick={() => change(Math.max(offset - pageSize, 0))}>Previous</button>
    <span aria-live="polite">Page {Math.floor(offset / pageSize) + 1}</span>
    <button type="button" className={styles.secondary} disabled={next === null} onClick={() => { if (next !== null) change(next); }}>Next</button>
  </nav>;
}

function QuestionList({ release, filter, onOpen, picker = false }: { release: DatasetId; filter: Cohort; onOpen: (row: OriginalQuestion) => void; picker?: boolean }) {
  const [offset, setOffset] = useState(0);
  const page = useJson<Page<OriginalQuestion>>(resource(release, 'questions', filter, { offset: String(offset) }));
  return <Result state={page}>{value => <>
    {value.items.length === 0 ? <p>No questions match this cohort.</p> :
      <ol className={styles.records}>{value.items.map(row => <li key={row.questionId}>
        <p className={styles.meta}>{row.questionId} · {row.category ?? UNRECORDED} · {row.submittedAt.slice(0, 10)} UTC</p>
        <button className={styles.recordButton} onClick={() => onOpen(row)}>{row.originalQuestion}</button>
        {!picker && <><p className={styles.raw}>{row.proposedSolution || 'No proposed solution recorded.'}</p><p className={styles.meta}>{row.displayName}</p></>}
      </li>)}</ol>}
    <PageControls label="Question pages" offset={offset} next={value.nextOffset} pageSize={25} change={setOffset} />
  </>}</Result>;
}

function Conversation({ release, filter, question, onClear }: { release: DatasetId; filter: Cohort; question: OriginalQuestion; onClear: () => void }) {
  const [offset, setOffset] = useState(0);
  const replies = useJson<Page<RecordedResponse>>(resource(release, 'responses', filter, { questionId: question.questionId, offset: String(offset) }));
  return <article>
    <button className={styles.secondary} onClick={onClear}>Choose another question</button>
    <p className={styles.meta}>{question.questionId} · {question.category ?? UNRECORDED} · {question.submittedAt} · {question.displayName}</p>
    <h3 className={styles.raw}>{question.originalQuestion}</h3>
    <h4>Proposed solution</h4><p className={styles.raw}>{question.proposedSolution || 'No proposed solution recorded.'}</p>
    <h4>Recorded responses</h4>
    <Result state={replies}>{value => <>
      {!value.items.length ? <p>No responses recorded.</p> : <ol className={styles.records}>{value.items.map(row => <li key={row.responseId}>
        <p className={styles.meta}>{row.responseId} · Source {row.sourceQuestionId} · {row.displayName} · {row.submittedAt}</p>
        <p className={styles.raw}>{row.responseText}</p>
      </li>)}</ol>}
      <PageControls label="Response pages" offset={offset} next={value.nextOffset} pageSize={25} change={setOffset} />
    </>}</Result>
  </article>;
}

function Temporal({ summary }: { summary: Overview }) {
  const [offset, setOffset] = useState(0);
  const page = summary.days.slice(offset, offset + 14);
  const max = Math.max(1, ...summary.days.flatMap(row => [row.questions, row.responses]));
  return <>
    <p>Counts by UTC activity day. Date filters select questions by submission day. This view follows all recorded responses to those questions, including later dates.</p>
    <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="UTC activity">
      <table><caption>Questions and responses by activity date</caption>
        <thead><tr><th scope="col">UTC date</th><th scope="col">Questions</th><th scope="col">Responses</th></tr></thead>
        <tbody>{page.map(row => <tr key={row.day}><th scope="row">{row.day}</th>
          <td>{number(row.questions)}<span className={styles.spark} style={{ width: `${100 * row.questions / max}%` }} aria-hidden="true" /></td>
          <td>{number(row.responses)}<span className={styles.spark} data-response style={{ width: `${100 * row.responses / max}%` }} aria-hidden="true" /></td>
        </tr>)}</tbody>
      </table>
    </div>
    {!page.length && <p>No dated activity in this cohort.</p>}
    <PageControls label="Activity pages" offset={offset} next={offset + 14 < summary.days.length ? offset + 14 : null} pageSize={14} change={setOffset} />
  </>;
}

function describe(filter: Cohort) {
  return [filter.category || 'All categories', filter.from ? `from ${filter.from}` : '', filter.through ? `through ${filter.through}` : '',
    filter.solution === 'any' ? '' : `solution ${filter.solution}`, filter.search ? `search “${filter.search}”` : ''].filter(Boolean).join(' · ');
}

function Comparison({ release, filter, a }: { release: DatasetId; filter: Cohort; a: Overview }) {
  const [other, setOther] = useState<Cohort>({ ...EMPTY_COHORT, category: UNRECORDED });
  const [days, setDays] = useState(7);
  const b = useJson<Overview>(resource(release, 'overview', other));
  const study = useJson<Study>(resource(release, 'study', filter, { days: String(days) }));
  return <>
    <p><strong>Cohort A</strong> {describe(filter)}</p>
    <CohortForm initial={other} title="Cohort B" onApply={setOther} />
    <p><strong>Cohort B</strong> {describe(other)}. Cohorts can overlap.</p>
    <Result state={b}>{value => <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Cohort measurements"><table>
      <caption>Counts and proportions for two selections</caption><thead><tr><th scope="col">Measurement</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
      <tbody>
        <tr><th scope="row">Questions</th><td>{number(a.questions)}</td><td>{number(value.questions)}</td></tr>
        <tr><th scope="row">Proposed solutions</th><td>{number(a.solutions)} ({percentage(a.solutions, a.questions)})</td><td>{number(value.solutions)} ({percentage(value.solutions, value.questions)})</td></tr>
        <tr><th scope="row">Responses</th><td>{number(a.responses)}</td><td>{number(value.responses)}</td></tr>
        <tr><th scope="row">Questions with responses</th><td>{number(a.withResponses)} ({percentage(a.withResponses, a.questions)})</td><td>{number(value.withResponses)} ({percentage(value.withResponses, value.questions)})</td></tr>
      </tbody></table></div>}</Result>
    <h3>{isActualRelease(release) ? "Fixed-window follow-up within Cohort A" : "Reference study within Cohort A"}</h3>
    <p>Compare questions with and without a proposed solution using equal observation windows. A question enters this analysis when its full follow-up window ends by the pinned dataset cutoff.</p>
    <label className={styles.shortLabel}>Follow-up window<select value={days} onChange={event => setDays(Number(event.target.value))}>
      <option value={1}>1 day</option><option value={3}>3 days</option><option value={7}>7 days</option><option value={14}>14 days</option>
    </select></label>
    <Result state={study}>{value => <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Recorded follow-up">
      <table><caption>Follow-up cutoff {value.cutoff}</caption><thead><tr><th scope="col">Question group</th><th scope="col">Eligible</th><th scope="col">With response</th><th scope="col">Responses</th><th scope="col">Mean first response, hours</th></tr></thead>
        <tbody>{Object.entries(value.cohorts).map(([group, row]) => <tr key={group}>
          <th scope="row">{group === 'withSolution' ? 'With proposed solution' : 'Without proposed solution'}</th>
          <td>{number(row.eligible)}</td><td>{number(row.withResponse)} ({percentage(row.withResponse, row.eligible)})</td>
          <td>{number(row.responses)}</td><td>{row.withResponse ? (row.firstResponseHours / row.withResponse).toFixed(2) : '—'}</td>
        </tr>)}</tbody>
      </table></div>}</Result>
  </>;
}

function Relational({ release, filter }: { release: DatasetId; filter: Cohort }) {
  const data = useJson<Relations>(resource(release, 'relations', filter));
  return <Result state={data}>{value => <ObservationMap data={value} />}</Result>;
}

export function Observatory({ initialRelease, initialCohort, actualHead, unavailableActual }: {
  initialRelease: DatasetId; initialCohort: Cohort; actualHead: ActualReleaseId | null; unavailableActual: boolean;
}) {
  const [release, setRelease] = useState(initialRelease);
  const isActual = isActualRelease(release);
  const [filter, setFilter] = useState(initialCohort);
  const [view, setView] = useState<View>('Corpus');
  const [question, setQuestion] = useState<OriginalQuestion | null>(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const manifest = useJson<Manifest>(resource(release, 'manifest', EMPTY_COHORT));
  const overview = useJson<Overview>(resource(release, 'overview', filter));
  const cohortKey = release + cohortParams(filter).toString();

  function update(next: DatasetId, selection: Cohort) {
    setRelease(next);
    setFilter(selection);
    setQuestion(null);
    const params = cohortParams(selection);
    params.set('dataset', next);
    window.history.replaceState(null, '', `?${params}`);
  }
  function openQuestion(row: OriginalQuestion) { setQuestion(row); setView('Conversation'); document.getElementById('view-heading')?.focus(); }
  function openSelection() {
    setWorkspaceOpen(true);
    requestAnimationFrame(() => document.getElementById('cohort-heading')?.focus());
  }

  return <main className={styles.page}>
    <header className={styles.intro}>
      <h1>Research Observatory</h1>
      <p>Discover a dataset, inspect the observations, and carry the same selection into your own investigation.</p>
      <Link href="/research-observatory/library">Open Research Library</Link>
    </header>
    <section className={styles.panel} aria-labelledby="dataset-catalogue">
      <div className={styles.line}><h2 id="dataset-catalogue">Dataset catalogue</h2><strong className={styles.chip}>{isActual ? "Participant observations" : "Synthetic research data"}</strong></div>
      <p>{isActual ? "Download exact accepted questions and responses. A pinned release remains unchanged as the collection grows." :
        "The reference releases contain constructed questions and responses for demonstration and methodological exercises."}</p>
      {unavailableActual && <p role="alert" className={styles.error}>The participant dataset is temporarily unavailable.</p>}
      <label className={styles.shortLabel}>Pinned dataset<select value={release} onChange={event => update(event.target.value as DatasetId, filter)}>
        {actualHead && <option value={actualHead}>Participant observations · latest ({actualHead})</option>}
        {isActual && release !== actualHead && <option value={release}>Participant observations · pinned ({release})</option>}
        {SYNTHETIC_RELEASES.map((item, index) => <option key={item} value={item}>Reference · {number(100 * 10 ** index)} questions · v1</option>)}
      </select></label>
      <Result state={manifest}>{value => <>
        <dl className={styles.metrics}>
          <div><dt>Original questions</dt><dd>{number(value.counts.questions)}</dd></div>
          <div><dt>Proposed solutions</dt><dd>{number(value.counts.solutions)}</dd></div>
          <div><dt>Responses</dt><dd>{number(value.counts.responses)}</dd></div>
          <div><dt>Questions with responses</dt><dd>{number(value.counts.withResponses)}</dd></div>
        </dl>
        <p className={styles.meta}>{value.activityFrom ? `${value.activityFrom} through ${value.activityThrough} UTC` : "No dated observations yet"} · <code>{value.schema}</code> · SHA-256 <code>{value.sha256.slice(0, 12)}…</code></p>
      </>}</Result>
      <div className={styles.actions}><button className={styles.button} onClick={openSelection}>Explore this dataset</button>
        <Link href="/research-observatory/library#data-dictionary">Data dictionary</Link>
        <Link href="/research-observatory/data-access">API and downloads</Link>
        <a href={resource(release, 'manifest', EMPTY_COHORT)}>Release manifest</a>
      </div>
    </section>
    {workspaceOpen && <div className={styles.workspace}>
      <section className={styles.panel} aria-labelledby="cohort-heading">
        <h2 id="cohort-heading" tabIndex={-1}>Define a cohort</h2>
        <CohortForm initial={filter} title="Cohort A" onApply={next => update(release, next)} />
        <p className={styles.meta}>{describe(filter)}</p>
        <Result state={overview}>{value => <p role="status">{number(value.questions)} questions and {number(value.responses)} responses in Cohort A.</p>}</Result>
        <div className={styles.actions}>
          <a href={resource(release, 'export', filter)}>Download selected observations</a>
          <a href={resource(release, 'manifest', filter)}>Selection manifest</a>
          <a href={resource(release, 'questions', filter)}>Questions API</a>
          <a href={resource(release, 'responses', filter)}>Responses API</a>
        </div>
      </section>
      <section className={styles.panel} aria-labelledby="view-heading">
        <div className={styles.line}><h2 id="view-heading" tabIndex={-1}>{view}</h2>
          <nav className={styles.actions} aria-label="Observation views">{views.map(name =>
            <button className={styles.secondary} key={name} aria-pressed={view === name} onClick={() => setView(name)}>{name}</button>)}</nav>
        </div>
        {view === 'Corpus' && <QuestionList key={cohortKey} release={release} filter={filter} onOpen={openQuestion} />}
        {view === 'Conversation' && (question ? <Conversation key={question.questionId} release={release} filter={filter} question={question} onClear={() => setQuestion(null)} /> :
          <><p>Choose a source question to read its responses in recorded order.</p><QuestionList key={cohortKey} release={release} filter={filter} onOpen={openQuestion} picker /></>)}
        {view === 'Temporal' && <Result state={overview}>{value => <Temporal key={cohortKey} summary={value} />}</Result>}
        {view === 'Comparative' && <Result state={overview}>{value => <Comparison key={release} release={release} a={value} filter={filter} />}</Result>}
        {view === 'Relational' && <Relational release={release} filter={filter} />}
      </section>
    </div>}
  </main>;
}
