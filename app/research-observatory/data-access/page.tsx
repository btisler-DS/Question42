import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '../../site-chrome';
import { researchMode } from '../../../lib/storage';
import styles from '../observatory.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Research data access | Question42',
  description: 'Download Question42 observations and verify a release using its manifest and read-only API.',
};

const reference = '/api/observatory/reference-100-v1';
const study = '?from=2024-01-08&through=2024-02-09';
const resources = [
  ['manifest', 'Release metadata, selection counts and SHA-256 fingerprints.'],
  ['overview', 'Counts by observation type, category and UTC date.'],
  ['questions', 'Paged original questions and proposed solutions in release order.'],
  ['responses', 'Paged responses associated with selected questions. Read one conversation with questionId.'],
  ['export', 'Complete selected raw observations as a JSON download.'],
  ['relations', 'Recorded associations and a separate derived analytical layer.'],
  ['study', 'Equal-window follow-up measurements from the selected observations.'],
] as const;

export default function DataAccessPage() {
  const showActual = researchMode() === 'public';
  return <><SiteHeader section="observatory" /><main className={[styles.page, styles.library].join(' ')}>
    <header className={styles.intro}><h1>Research data access</h1>
      <p>Choose a pinned release, define your selection, and carry its observations and manifest into your own tools.</p>
      <Link href="/research-observatory#dataset-catalogue">Browse the dataset catalogue</Link>
    </header>
    <section className={styles.panel} aria-labelledby="download-data">
      <h2 id="download-data">Download and verify a selection</h2>
      <ol>
        <li>Choose a release in the catalogue and apply your cohort filters.</li>
        <li>Download the selected JSON and its selection manifest. Keep the release identifier, filters, and fingerprint with your work.</li>
        <li>Compute the SHA-256 of the downloaded file and compare it with <code>selectionSha256</code>. Use the raw file as downloaded, since changing its formatting changes the fingerprint.</li>
      </ol>
      <p>Reference releases use synthetic observations. The catalogue labels participant releases and synthetic releases separately.</p>
      <div className={styles.actions}>
        {showActual && <><a href="/api/observatory/actual/manifest">Current participant manifest</a>
          <a href="/api/observatory/actual/export">Download current participant observations</a></>}
        <a href={reference + '/export' + study}>Example selection JSON</a>
        <a href={reference + '/manifest' + study}>Example selection manifest</a>
        <Link href="/research-observatory/library#data-dictionary">Canonical data dictionary</Link>
        <a href="/observatory-reference/observation-schema.json">Machine-readable schema</a>
      </div>
    </section>
    <section className={styles.panel} aria-labelledby="read-api">
      <h2 id="read-api">Read-only API</h2>
      <p>Use <code>/api/observatory/{'{release}'}/{'{resource}'}</code> on the Observatory site. The catalogue supplies release identifiers.</p>
      {showActual && <p>The <code>actual</code> alias redirects to the latest pinned participant release. Reuse the pinned identifier and matching selection fingerprint to reproduce a download.</p>}
      <p>Use the same category, inclusive UTC question dates (<code>from</code> and <code>through</code>), search text, and solution filter across your requests. Related responses remain in the cohort even if their timestamps fall after the question date range.</p>
      <p>For question and response pages, use the returned <code>nextOffset</code> until it is null. <code>limit</code> defaults to 25 and accepts up to 500.</p>
      <div className={styles.tableWrap} role="region" aria-label="Read resources" tabIndex={0}>
        <table><caption>Resources for a pinned release</caption>
          <thead><tr><th scope="col">Resource</th><th scope="col">Returns</th></tr></thead>
          <tbody>{resources.map(([name, description]) =>
            <tr key={name}><th scope="row"><code>{name}</code></th><td>{description}</td></tr>)}</tbody>
        </table>
      </div>
      <p>In your analysis, join responses to questions using <code>sourceQuestionId</code> and <code>questionId</code>. When comparing external datasets, document their sources, time alignment and missing dates, and keep your results separate from the raw download.</p>
      <p><Link href="/research-observatory/library">Reproduce the reference study or create a variation</Link></p>
    </section>
  </main></>;
}
