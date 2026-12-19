"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import type { Question, ResponseEntry } from '../../lib/question42';
import { withholdsRelationship } from '../../lib/question42';
import { ATTRIBUTES, ATTRIBUTE_LABELS, canonicalTime, type Observation } from '../../lib/explorer/dataset';
import { directedPath, neighbors, type Graph, type Scope } from '../../lib/explorer/graph';
import { nodeLabel } from './field';
import styles from './explorer.module.css';
import { GuideReturn } from './guided';

const formatTimestamp = (date: string | null) => date ? date.replace('T', ' ').replace(/\.\d+Z$/, ' UTC') : 'Unrecorded';
async function json<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('This public question or response page is unavailable. Reload to try again.');
  return response.json();
}

function QuestionRecord({ node, cutoff, children }: { node: Observation; cutoff: string | null; children?: ReactNode }) {
  const [state, setState] = useState<{ question?: Question; responses: ResponseEntry[]; cursor: string | null; error?: string }>({ responses: [], cursor: null });
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (node.content) return;
    const abort = new AbortController();
    const id = encodeURIComponent(node.id);
    Promise.all([json<{ question: Question }>(`/api/questions?id=${id}`, abort.signal), json<{ responses: ResponseEntry[]; nextCursor: string | null }>(`/api/responses?questionId=${id}`, abort.signal)])
      .then(([{ question }, { responses, nextCursor }]) => { if (!abort.signal.aborted) setState({ question, responses, cursor: nextCursor }); })
      .catch(error => { if (!abort.signal.aborted) setState({ responses: [], cursor: null, error: error.message }); });
    return () => abort.abort();
  }, [node]);
  const question = node.content?.question ?? state.question;
  const responses = (node.content?.responses ?? state.responses).filter(row => !cutoff || (canonicalTime(row.createdAt) ?? '\uffff') <= cutoff);
  async function loadMore() {
    setMore(true);
    try {
      const next = await json<{ responses: ResponseEntry[]; nextCursor: string | null }>(`/api/responses?questionId=${encodeURIComponent(node.id)}&cursor=${encodeURIComponent(state.cursor ?? '')}`);
      setState(previous => ({ ...previous, responses: [...previous.responses, ...next.responses], cursor: next.nextCursor, error: undefined }));
    } catch (error) { setState(previous => ({ ...previous, error: (error as Error).message })); }
    finally { setMore(false); }
  }
  return <>
    <p className={styles.help}>{node.id} · {formatTimestamp(node.createdAt)}</p>
    {state.error && <p className={styles.notice} role="alert">{state.error}</p>}
    {!question && !state.error && <p role="status">Loading public observation…</p>}
    {!question && children}
    {question && <>
      <h4>{question.question}</h4><p className={styles.help}>{question.author} · {node.category ?? 'Unrecorded category'} · {node.interrogative ?? 'Unrecorded interrogative'}</p>
      <div className={styles.answer}><strong>Original answer</strong><p>{question.answer || 'No answer recorded.'}</p></div>
      {children}
      <details><summary>Recorded attributes</summary><dl className={styles.attributeList}>{ATTRIBUTES.map(key => <div key={key}><dt>{ATTRIBUTE_LABELS[key]}</dt><dd>{question[key] || 'Unrecorded'}</dd></div>)}</dl></details>
      {question.relatedTo && withholdsRelationship(question.inquiryCondition) && <p className={styles.help}>Proposed target {nodeLabel(question.relatedTo)} · assessment {question.inquiryCondition}.</p>}
      <details><summary>Responses {responses.length ? `(${responses.length}${state.cursor ? ' loaded' : ''})` : ''}</summary>
        {responses.length ? responses.map(response => <div className={styles.reply} key={response.id}><strong>{response.author}</strong><p className={styles.help}>{formatTimestamp(canonicalTime(response.createdAt))}</p><p>{response.body}</p>{response.relativeConnection && <p className={styles.help}>Recorded connection · {response.relativeConnection}</p>}</div>) : <p className={styles.help}>No responses in the loaded time cut.</p>}
        {state.cursor && <button className={styles.controlButton} onClick={loadMore} disabled={more}>{more ? 'Loading…' : 'Load next response page'}</button>}
      </details>
    </>}
  </>;
}

export function Inspector({ node, graph, cutoff, selected, scope, guided, highlighted, onPick, onSelect, onScope, onCompare }: {
  node: Observation | undefined; graph: Graph; cutoff: string | null; selected: string[];
  scope: Scope; onPick: (id: string) => void; onSelect: (id: string) => void; onScope: (scope: Scope) => void;
  onCompare: (event: MouseEvent<HTMLAnchorElement>) => void;
  guided: boolean; highlighted: boolean;
}) {
  const id = node?.id;
  const graphNode = id ? graph.nodes.get(id) : undefined;
  const recorded = id ? graph.edges.filter(edge => edge.source === id || edge.target === id) : [];
  const comparison = node && <div className={styles.inlineControls}>
    <button className={styles.controlButton} aria-pressed={selected.includes(node.id)} onClick={() => onSelect(node.id)}>{selected.includes(node.id) ? 'Remove from comparison' : 'Add to comparison'}</button>
    {selected.length === 1 && <span className={styles.help}>Add one more question to compare.</span>}
    {selected.length > 1 && <a className={styles.textButton} href="#investigation-panel" onClick={onCompare}>Compare {selected.length} selected questions</a>}
  </div>;
  return <section className={`${styles.panel} ${highlighted ? styles.guideTarget : ''}`} aria-labelledby="question-inspector"><h2 id="question-inspector" tabIndex={-1}>Question inspector</h2>
    {guided && <GuideReturn />}
    {!node ? <p className={styles.help}>Select a dot in the network or open a question in the table.</p> : <>
      {!graphNode && <p className={styles.notice}>This question is outside the date shown in the timeline.</p>}
      {!graphNode && cutoff ? <><p className={styles.help}>Question {nodeLabel(node.id)} · {formatTimestamp(node.createdAt)}</p>{comparison}</> :
        <QuestionRecord key={node.id} node={node} cutoff={cutoff}>
          {comparison}
          <div className={styles.inspectorActions}>
            <h3>Explore from this question</h3>
            <p className={styles.help}>Network focus follows links in either direction.</p>
            <div className={styles.inlineControls}>
              <button className={styles.controlButton} disabled={!graphNode} aria-pressed={scope.kind === 'immediate' && scope.id === node.id} onClick={() => onScope({ kind: 'immediate', id: node.id })}>Direct network (1 hop)</button>
              <button className={styles.controlButton} disabled={!graphNode} aria-pressed={scope.kind === 'extended' && scope.id === node.id} onClick={() => onScope({ kind: 'extended', id: node.id })}>Extended network (2 hops)</button>
              <button className={styles.controlButton} disabled={!graphNode} aria-pressed={scope.kind === 'component' && scope.id === node.id} onClick={() => onScope({ kind: 'component', id: node.id })}>Entire connected group</button>
            </div>
            {graphNode && <p className={styles.help}>Degree at this date {graphNode.degree} · in-degree centrality {graph.nodes.size > 1 ? (graphNode.incoming.length / (graph.nodes.size - 1)).toFixed(4) : 'undefined'}</p>}
          </div>
          <h3>Recorded relationships</h3>
          {!recorded.length ? <p className={styles.help}>No links in the date shown.</p> : <ul className={styles.connectionList}>{recorded.map(edge => {
            const other = edge.source === node.id ? edge.target : edge.source;
            return <li key={`${edge.source}:${edge.target}`}><button className={styles.textButton} onClick={() => onPick(other)}>{edge.source === node.id ? 'To' : 'From'} {nodeLabel(other)}</button>
              <span className={styles.help}>{edge.recordedAt ? formatTimestamp(edge.recordedAt) : 'Relationship time unrecorded'}</span></li>;
          })}</ul>}
        </QuestionRecord>}
    </>}
  </section>;
}

export function QuestionTable({ graph, selected, onPick, onSelect }: { graph: Graph; selected: string[]; onPick: (id: string) => void; onSelect: (id: string) => void }) {
  const [page, setPage] = useState(0);
  const size = 25;
  const pages = Math.max(1, Math.ceil(graph.nodes.size / size));
  const current = Math.min(page, pages - 1);
  const items = [...graph.nodes.values()].slice(current * size, (current + 1) * size);
  return <>
    <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Question observations table"><table>
      <caption>{graph.nodes.size.toLocaleString()} questions in the field selection</caption>
      <thead><tr><th scope="col">Compare</th><th scope="col">Question</th><th scope="col">Category</th><th scope="col">Interrogative</th><th scope="col">Submitted (UTC)</th><th scope="col">Responses</th><th scope="col">Degree</th><th scope="col">In-degree centrality</th></tr></thead>
      <tbody>{items.map(({ observation: node, responses, degree, incoming }) => <tr key={node.id}>
        <td><input type="checkbox" aria-label={`Compare ${nodeLabel(node.id)}`} checked={selected.includes(node.id)} onChange={() => onSelect(node.id)} /></td>
        <th scope="row"><button className={styles.textButton} onClick={() => onPick(node.id)} title={node.id}>{nodeLabel(node.id)}</button>{node.content && <div>{node.content.question.question}</div>}</th>
        <td>{node.category ?? 'Unrecorded'}</td><td>{node.interrogative ?? 'Unrecorded'}</td><td>{node.createdAt?.slice(0, 10) ?? 'Unrecorded'}</td><td>{responses}</td><td>{degree}</td>
        <td>{graph.nodes.size > 1 ? (incoming.length / (graph.nodes.size - 1)).toFixed(4) : 'Undefined'}</td>
      </tr>)}</tbody>
    </table></div>
    <div className={styles.inlineControls}>
      <button className={styles.controlButton} disabled={!current} onClick={() => setPage(current - 1)}>Previous table page</button>
      <span className={styles.help}>Page {current + 1} of {pages}</span>
      <button className={styles.controlButton} disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Next table page</button>
    </div>
  </>;
}

export function QuestionComparison({ selected, observations, graph, cutoff, onPick, onSelect, onScope }: {
  selected: string[]; observations: Map<string, Observation>; graph: Graph; cutoff: string | null;
  onPick: (id: string) => void; onSelect: (id: string) => void; onScope: (scope: Scope) => void;
}) {
  const [pair, setPair] = useState({ from: '', to: '' });
  if (selected.length < 2) return <p className={styles.help}>Add two or more questions from the inspector or table to compare them.</p>;
  const from = selected.includes(pair.from) ? pair.from : selected[0];
  const to = selected.includes(pair.to) && pair.to !== from ? pair.to : selected.find(id => id !== from)!;
  const toNeighbors = neighbors(graph, to);
  const shared = [...neighbors(graph, from)].filter(id => toNeighbors.has(id));
  const direct = graph.edges.filter(edge => (edge.source === from && edge.target === to) || (edge.source === to && edge.target === from));
  const forward = directedPath(graph, from, to), reverse = directedPath(graph, to, from);
  const chips = (ids: string[]) => ids.map(id => <button className={styles.textButton} key={id} onClick={() => onPick(id)}>{nodeLabel(id)}</button>);
  return <>
    <div className={styles.compareGrid}>{selected.map(id => {
      const node = observations.get(id);
      return <article className={styles.compareCard} key={id}>
        <button className={styles.textButton} onClick={() => onSelect(id)}>Remove {nodeLabel(id)}</button>
        {node && (!cutoff || graph.nodes.has(id)) ? <QuestionRecord node={node} cutoff={cutoff} /> : <p className={styles.help}>Outside the current time cut.</p>}
      </article>;
    })}</div>
    <div className={styles.pair}>
      <label>Path from<select value={from} onChange={e => setPair({ ...pair, from: e.target.value })}>{selected.map(id => <option key={id} value={id}>{nodeLabel(id)}</option>)}</select></label>
      <label>Path to<select value={to} onChange={e => setPair({ ...pair, to: e.target.value })}>{selected.filter(id => id !== from).map(id => <option key={id} value={id}>{nodeLabel(id)}</option>)}</select></label>
    </div>
    <dl className={styles.attributeList}>
      <div><dt>Direct ties</dt><dd>{direct.length ? direct.map(edge => <span key={edge.source}>{nodeLabel(edge.source)} → {nodeLabel(edge.target)} · {formatTimestamp(edge.recordedAt)}</span>) : 'None in this time cut'}</dd></div>
      <div><dt>Shared neighbors</dt><dd>{shared.length ? chips(shared) : 'None in this time cut'}</dd></div>
      <div><dt>Forward path</dt><dd>{forward ? chips(forward) : 'No directed path recorded'}</dd></div>
      <div><dt>Reverse path</dt><dd>{reverse ? chips(reverse) : 'No directed path recorded'}</dd></div>
    </dl>
    <button className={styles.controlButton} onClick={() => onScope({ kind: 'connections', ids: [...new Set([from, to, ...shared, ...(forward ?? []), ...(reverse ?? [])])] })}>Expand connections in field</button>
  </>;
}
