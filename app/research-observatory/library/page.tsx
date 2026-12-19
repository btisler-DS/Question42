import Link from 'next/link';
import type { Metadata } from 'next';
import { SiteHeader } from '../../site-chrome';
import styles from '../observatory.module.css';

export const metadata: Metadata = { title: 'Open Research Library | Question42' };
const pinned = { dataset: 'reference-100-v1', from: '2024-01-08', through: '2024-02-09' };
const url = new URLSearchParams(pinned).toString();
const query = new URLSearchParams({ from: pinned.from, through: pinned.through }).toString();
const api = '/api/observatory/reference-100-v1';

export default function OpenResearchLibrary() {
  return <><SiteHeader section="observatory" /><main className={`${styles.page} ${styles.library}`}>
    <header className={styles.intro}><h1>Open Research Library</h1><p>Reproduce the reference study or carry its methods into your own investigation.</p>
      <Link href="/research-observatory">Back to dataset catalogue</Link>
    </header>
    <section className={styles.panel} aria-labelledby="reference-study">
      <h2 id="reference-study">Reference study</h2>
      <h3>Do questions with a proposed solution receive earlier or more frequent responses?</h3>
      <p>Use synthetic release <code>reference-100-v1</code>. The study selects questions recorded January 8 through February 9, 2024 UTC. It compares questions with and without proposed solutions using a seven-day follow-up window.</p>
      <ol>
        <li>Open the study cohort in the Research Observatory. Check the active dates and inspect an original question, its proposed solution, and its conversation.</li>
        <li>Use Temporal to read activity over time. In Comparative, select a second cohort by category to see which records change. Read the fixed-window study within Cohort A.</li>
        <li>Download the selected observations and check them against the selection manifest. Run the notebook on the same pinned release and selection.</li>
        <li>Try a one-day follow-up in a branch or fork and compare it with the pinned seven-day baseline.</li>
      </ol>
      <div className={styles.actions}>
        <Link href={`/research-observatory?${url}`}>Open the study cohort</Link>
        <a href="/observatory-reference/response-follow-up.ipynb" download>Python notebook</a>
        <a href="/observatory-reference/reference-100-v1.json" download>Full pinned synthetic dataset</a>
        <a href="/observatory-reference/reference-100-v1-manifest.json" download>Pinned manifest</a>
        <a href={`${api}/export?${query}`}>Study cohort JSON</a>
        <a href={`${api}/manifest?${query}`}>Study cohort manifest</a>
      </div>
      <p>Keep the notebook, full pinned dataset, and pinned manifest together to reproduce the study offline.</p>
      <p className={styles.meta}>The notebook checks the source fingerprint, verifies the selected observations and reports eligibility, response counts and timing. The demonstration describes constructed observations.</p>
    </section>
    <section className={styles.panel} aria-labelledby="discovery-journal">
      <h2 id="discovery-journal">Discovery journal</h2>
      <h3>Does the comparison change when the response window changes?</h3>
      <p><strong>Observation.</strong> Responses appear at different times after their source question. A measurement window determines which of them count.</p>
      <p><strong>Emerging inquiry.</strong> Would a comparison produce the same ordering with one day and seven days of follow-up?</p>
      <p><strong>Next investigation.</strong> Keep the pinned source and date filter, vary the follow-up window, and report the denominator and the changes for each group.</p>
    </section>
    <section className={styles.panel} aria-labelledby="branches">
      <h2 id="branches">Develop an independent study</h2>
      <p>Start a Git branch from the reference revision, fork the software repository, or copy the synthetic artifacts into your own repository. Keep the reference dataset and manifest in your working copy and put transformations and results in separate files.</p>
      <p>Record the dataset fingerprint, cohort, program revision, parameters, and interpretation. Share the revision of your own branch or repository. This keeps canonical observations and the project’s main branch intact.</p>
    </section>
    <section className={styles.panel} aria-labelledby="data-dictionary">
      <h2 id="data-dictionary">Canonical data dictionary</h2>
      <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Observation fields">
        <table><caption>Six question fields and five response fields</caption>
          <thead><tr><th scope="col">Record</th><th scope="col">JSON field</th><th scope="col">Meaning</th></tr></thead>
          <tbody>{[
            ['Question', 'questionId', 'Stable source ID.'],
            ['Question', 'originalQuestion', 'Verbatim text of the accepted question.'],
            ['Question', 'proposedSolution', 'Verbatim optional solution. An empty string represents no supplied text.'],
            ['Question', 'displayName', 'Chosen name or nickname, or Anonymous.'],
            ['Question', 'category', 'Deliberately selected category. Null means unrecorded.'],
            ['Question', 'submittedAt', 'UTC submission time in ISO 8601 format.'],
            ['Response', 'responseId', 'Stable response ID.'],
            ['Response', 'sourceQuestionId', 'ID of the question under which the response was submitted.'],
            ['Response', 'responseText', 'Verbatim text of the response, including any further questions or proposed solutions.'],
            ['Response', 'displayName', 'Chosen name or nickname, or Anonymous.'],
            ['Response', 'submittedAt', 'UTC submission time in ISO 8601 format.'],
          ].map(([kind, field, meaning]) => <tr key={kind+field}><td>{kind}</td><th scope="row"><code>{field}</code></th><td>{meaning}</td></tr>)}</tbody>
        </table>
      </div>
      <p>The synthetic Gateway returns raw questions and responses, with manifest and analytical data available separately. <Link href="/research-observatory/data-access">Read the API and download instructions.</Link></p>
    </section>
  </main></>;
}
