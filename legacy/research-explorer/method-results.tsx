import styles from './explorer.module.css';

const labels: Record<string, string> = {
  iterations: 'Rounds completed', qualifyingPairs: 'Pairs meeting threshold', threshold: 'Minimum similarity',
  communitySizes: 'Community-size distribution', degree: 'Degree distribution', componentSizes: 'Component-size distribution',
  paths: 'Directed path statistics', mean: 'Mean path length', longest: 'Longest path', isolated: 'Isolated questions',
  centralityDistribution: 'In-degree centrality distribution', density: 'Network density', frequency: 'Question frequency by UTC day',
};

export function SimilarityPairs({ pairs, recorded }: { pairs: DerivedConnection[]; recorded: Connection[] }) {
  const limit = 25;
  const targets = new Map(recorded.map(edge => [edge.source, edge.target]));
  return <details>
    <summary>Inspect qualifying pairs ({pairs.length.toLocaleString()})</summary>
    {pairs.length === 0 ? <p className={styles.help}>No pairs met the threshold for this selection.</p> :
      <div className={styles.tableWrap}><table>
        <caption>Derived similarity and any direct recorded arrow in this selection</caption>
        <thead><tr><th scope="col">Question pair</th><th scope="col">Jaccard similarity</th><th scope="col">Recorded arrow</th></tr></thead>
        <tbody>{pairs.slice(0, limit).map(({ source, target, weight }) => {
          const forward = targets.get(source) === target;
          const backward = targets.get(target) === source;
          const direction = forward && backward ? 'Both directions' : forward ? `${nodeLabel(source)} → ${nodeLabel(target)}` : backward ? `${nodeLabel(target)} → ${nodeLabel(source)}` : 'None in selection';
          return <tr key={`${source}:${target}`}><th scope="row">{nodeLabel(source)} and {nodeLabel(target)}</th>
            <td>{weight.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</td><td>{direction}</td></tr>;
        })}</tbody>
      </table></div>}
    {pairs.length > limit && <p className={styles.help}>Showing the first {limit} pairs. Save &amp; export → JSON includes all pairs for this synthetic selection.</p>}
  </details>;
}

export function resultLabel(key: string) {
  return labels[key] ?? key.replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`).replace(/^./, character => character.toUpperCase());
}

export function MethodResults({ summary }: { summary: Record<string, unknown> }) {
  const entries = Object.entries(summary);
  const scalar = entries.filter(([, value]) => value === null || typeof value !== 'object');
  const grouped = entries.filter((entry): entry is [string, Record<string, unknown>] => entry[1] !== null && typeof entry[1] === 'object');
  const display = (value: unknown) => value === null ? 'Undefined' : typeof value === 'number'
    ? value.toLocaleString(undefined, { maximumFractionDigits: 4 }) : String(value);
  return <div>
    {scalar.length > 0 && <dl className={styles.resultMetrics}>{scalar.map(([key, value]) => <div key={key}>
      <dt>{resultLabel(key)}</dt><dd>{display(value)}</dd>
    </div>)}</dl>}
    {grouped.map(([group, values]) => <details key={group}><summary>{resultLabel(group)}</summary>
      <dl className={`${styles.attributeList} ${styles.resultDistribution}`}>
        {Object.entries(values).map(([key, value]) => <div key={key}><dt>{resultLabel(key)}</dt><dd>{display(value)}</dd></div>)}
      </dl>
    </details>)}
  </div>;
}
import type { Connection } from '../../lib/explorer/dataset';
import type { DerivedConnection } from '../../lib/explorer/methods';
import { nodeLabel } from './field';
