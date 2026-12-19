"use client";

import { useEffect, useState } from 'react';
import { CATEGORIES, INTERROGATIVES } from '../../lib/question42';
import { ATTRIBUTES, ATTRIBUTE_LABELS, type DatasetChoice } from '../../lib/explorer/dataset';
import { COLOR_OPTIONS, SIZE_OPTIONS, type ViewConfig, type Stats } from '../../lib/explorer/investigations';
import type { Filters } from '../../lib/explorer/graph';
import styles from './explorer.module.css';

export function ResearchControls({ choice, filters, view, onChoice, onFilter, onView, onReset, onRefresh }: {
  choice: DatasetChoice; filters: Filters; view: ViewConfig; onChoice: (value: DatasetChoice) => void;
  onFilter: <Key extends keyof Filters>(key: Key, value: Filters[Key]) => void;
  onView: <Key extends keyof ViewConfig>(key: Key, value: ViewConfig[Key]) => void;
  onReset: () => void; onRefresh: () => void;
}) {
  const [controlsOpen, setControlsOpen] = useState(false);
  return <section className={styles.panel} aria-labelledby="research-controls">
    <div className={styles.sectionLine}>
      <h2 id="research-controls">Research controls</h2>
      <button className={`${styles.controlButton} ${styles.mobileControlToggle}`} aria-expanded={controlsOpen}
        aria-controls="research-control-options" onClick={() => setControlsOpen(open => !open)}>{controlsOpen ? 'Hide controls' : 'Dataset and filters'}</button>
    </div>
    <div id="research-control-options" className={`${styles.controlOptions}${controlsOpen ? '' : ` ${styles.mobileControlsClosed}`}`}>
    <label>Dataset<select value={choice} onChange={e => onChoice(e.target.value as DatasetChoice)}>
      <option value="synthetic-100">Synthetic · 100 questions</option><option value="synthetic-1000">Synthetic · 1,000 questions</option>
      <option value="synthetic-10000">Synthetic · 10,000 questions</option><option value="public">Public exchange</option>
    </select></label>
    {choice === 'public' && <button className={styles.controlButton} onClick={onRefresh}>Refresh public snapshot</button>}
    <fieldset><legend>Question filters</legend>
      <label>Search questions and answers<input type="search" value={filters.search} maxLength={200} onChange={e => onFilter('search', e.target.value)} /></label>
      <label>Category<select value={filters.category} onChange={e => onFilter('category', e.target.value)}>
        <option value="">All categories</option>{[...CATEGORIES, 'Unrecorded'].map(option => <option key={option}>{option}</option>)}
      </select></label>
      <label>Recorded interrogative<select value={filters.interrogative} onChange={e => onFilter('interrogative', e.target.value)}>
        <option value="">All interrogatives</option>{[...INTERROGATIVES, 'Unrecorded'].map(option => <option key={option}>{option}</option>)}
      </select></label>
      <label>Connectivity<select value={filters.connectivity} onChange={e => onFilter('connectivity', e.target.value as Filters['connectivity'])}>
        <option value="all">Connected and isolated</option><option value="connected">Connected questions</option><option value="isolated">Isolated questions</option>
      </select></label>
      <details><summary>Dates, counts and recorded attributes</summary>
        <div className={styles.pair}><label>Submitted from<input type="date" value={filters.from} onChange={e => onFilter('from', e.target.value)} /></label>
          <label>Submitted through<input type="date" value={filters.to} onChange={e => onFilter('to', e.target.value)} /></label></div>
        <div className={styles.pair}><label>Min. responses<input type="number" min="0" step="1" value={filters.minResponses} onChange={e => onFilter('minResponses', e.target.value)} /></label>
          <label>Max. responses<input type="number" min="0" step="1" value={filters.maxResponses} onChange={e => onFilter('maxResponses', e.target.value)} /></label></div>
        <div className={styles.pair}><label>Min. connections<input type="number" min="0" step="1" value={filters.minDegree} onChange={e => onFilter('minDegree', e.target.value)} /></label>
          <label>Max. connections<input type="number" min="0" step="1" value={filters.maxDegree} onChange={e => onFilter('maxDegree', e.target.value)} /></label></div>
        <label>Recorded attribute<select value={filters.attribute} onChange={e => onFilter('attribute', e.target.value as Filters['attribute'])}>
          <option value="">Any attribute</option>{ATTRIBUTES.map(key => <option key={key} value={key}>{ATTRIBUTE_LABELS[key]}</option>)}
        </select></label>
        {filters.attribute && <label>Attribute match<select value={filters.attributeMode} onChange={e => onFilter('attributeMode', e.target.value as Filters['attributeMode'])}>
          <option value="recorded">Recorded</option><option value="missing">Unrecorded</option><option value="equals">Exact value</option>
        </select></label>}
        {filters.attribute && filters.attributeMode === 'equals' && <label>Attribute value<input maxLength={200} value={filters.attributeValue} onChange={e => onFilter('attributeValue', e.target.value)} /></label>}
        <p className={styles.help}>Dates are UTC. Connection counts use the full field at the active time cut before other filters.</p>
      </details>
      <button className={styles.controlButton} onClick={onReset}>Clear filters</button>
    </fieldset>
    <fieldset><legend>Visualization</legend>
      <label>Node color<select value={view.color} onChange={e => onView('color', e.target.value as ViewConfig['color'])}>{COLOR_OPTIONS.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Node size<select value={view.size} onChange={e => onView('size', e.target.value as ViewConfig['size'])}>{SIZE_OPTIONS.map(value => <option key={value}>{value}</option>)}</select></label>
      <details><summary>Layout parameters</summary>
        <label>Layout seed<input type="number" min="0" max="4294967295" step="1" value={view.seed} onChange={e => {
          const number = e.target.valueAsNumber;
          if (Number.isInteger(number) && number >= 0 && number <= 4294967295) onView('seed', number);
        }} /></label>
        <p className={styles.help}>120 force iterations, 38-unit link distance, repulsion −35 and collision radius 6. Filters retain the underlying positions. Use Ctrl or ⌘ with the wheel, or the zoom buttons.</p>
      </details>
    </fieldset>
    </div>
  </section>;
}

type TimelineCounts = { questions: number; responses: number; relationships: number };
export function Timeline({ days, day, compareDay, differences, unavailable, onDay, onCompare }: {
  days: string[]; day: string; compareDay: string; differences: { before: TimelineCounts; delta: TimelineCounts } | null;
  unavailable: { questions: number; responses: number; relationships: number }; onDay: (day: string) => void; onCompare: (day: string) => void;
}) {
  const [playing, setPlaying] = useState(false);
  const index = day ? days.indexOf(day) : days.length;
  useEffect(() => {
    if (!playing || !days.length) return;
    if (index === days.length - 1) { setPlaying(false); return; }
    const next = !day || index < 0 ? 0 : index + 1;
    const timer = window.setTimeout(() => onDay(days[next]), 460);
    return () => window.clearTimeout(timer);
  }, [playing, day, index, days, onDay]);
  const signed = (value: number) => value > 0 ? `+${value}` : String(value);
  return <section className={styles.timeline} aria-labelledby="timeline-heading">
    <div className={styles.sectionLine}><h3 id="timeline-heading" tabIndex={-1}>Timeline</h3><span className={styles.help}>{day ? `Through ${day} UTC` : 'Latest recorded field'}</span></div>
    <div className={styles.timelineTrack}>
      <button className={styles.controlButton} disabled={!days.length} onClick={() => {
        if (playing) setPlaying(false);
        else { if (index >= days.length - 1) onDay(days[0]); setPlaying(true); }
      }}>{playing ? 'Pause timeline' : 'Play timeline'}</button>
      <input aria-label="Timeline position" aria-valuetext={day || 'Latest recorded field'} disabled={!days.length} type="range" min="0" max={days.length}
        value={index < 0 ? Math.max(0, days.findIndex(d => d >= day)) : index} onChange={e => { setPlaying(false); onDay(days[Number(e.target.value)] ?? ''); }} />
      <button className={styles.controlButton} onClick={() => { setPlaying(false); onDay(''); }}>Latest</button>
    </div>
    {days.length > 0 && <p className={styles.help}>Recorded dates · {days[0]} to {days[days.length - 1]} UTC</p>}
    <div className={styles.pair}>
      <label>View through<input type="date" value={day} onChange={e => { setPlaying(false); onDay(e.target.value); }} /></label>
      <label>Compare with<input type="date" value={compareDay} onChange={e => onCompare(e.target.value)} /></label>
    </div>
    {differences && <div>
      <table className={styles.timelineComparison}>
        <caption>Change from comparison date</caption>
        <thead><tr><th scope="col">Count</th><th scope="col">{day || 'Latest'}</th><th scope="col">{compareDay}</th><th scope="col">Change</th></tr></thead>
        <tbody>{(['questions', 'responses', 'relationships'] as const).map(metric => <tr key={metric}>
          <th scope="row">{metric[0].toUpperCase() + metric.slice(1)}</th><td>{differences.before[metric] + differences.delta[metric]}</td>
          <td>{differences.before[metric]}</td><td>{signed(differences.delta[metric])}</td>
        </tr>)}</tbody>
      </table>
      <button className={styles.controlButton} onClick={() => { setPlaying(false); onDay(compareDay); onCompare(day); }}>{day ? 'Swap dates' : 'View comparison date'}</button>
    </div>}
    {(day || compareDay) && Object.values(unavailable).some(Boolean) && <p className={styles.notice}>Historical states omit observations without recorded times: {unavailable.questions} questions, {unavailable.responses} responses and {unavailable.relationships} relationships across this dataset.</p>}
  </section>;
}

const print = (value: number | null) => value === null ? 'Undefined' : value.toLocaleString(undefined, { maximumFractionDigits: 4 });
export function MeasurementPanel({ stats, baseline, full = false }: { stats: Stats; baseline: Stats; full?: boolean }) {
  const simple = [ ['Questions', stats.questions], ['Responses', stats.responses], ['Relationships', stats.relationships],
    ['Weak components', stats.components], ['Isolated questions', stats.isolated], ['Density', stats.density],
    ['Mean path length', stats.paths.mean], ['Longest path', stats.paths.longest], ['Reachable ordered pairs', stats.paths.reachablePairs] ] as const;
  return <section aria-labelledby={full ? 'collection-measurements' : 'field-measurements'}>
    <h3 id={full ? 'collection-measurements' : 'field-measurements'}>{full ? 'Complete dataset measurements' : 'Selection measurements'}</h3>
    <dl className={styles.metrics}>
      {simple.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{print(value)}</dd></div>)}
    </dl>
    <p className={styles.help}>Full current time cut · {baseline.questions} questions · {baseline.responses} responses · {baseline.relationships} relationships.</p>
    <details><summary>Distributions, centrality and definitions</summary>
      <div className={styles.distributions}>
        {([['Degree', stats.degree], ['Component size', stats.componentSizes], ['Category', stats.categories], ['Interrogative', stats.interrogatives], ['Question frequency by UTC day', stats.frequency]] as const).map(([label, values]) =>
          <div key={String(label)}><strong>{String(label)}</strong><dl>{Object.entries(values).map(([key, count]) => <div key={key}><dt>{key}</dt><dd>{count}</dd></div>)}</dl></div>)}
      </div>
      <p className={styles.help}>Counts describe the current induced selection. Degree counts incoming plus outgoing recorded edges. Components ignore direction for grouping; shortest paths follow it. Density divides edges by possible non-self directed edges. Mean path length uses reachable ordered pairs. Inspector centrality is incoming edges divided by possible incoming edges. Frequency uses question submission dates. Missing attributes stay unrecorded.</p>
    </details>
  </section>;
}
