import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { GUIDE_URL, RESEARCH_QUESTION, STAGE_ORDER, STAGES } from '../../../lib/explorer/guided-investigation';
import { DownloadReferencePackage } from '../guided';
import { ExplorerHeader } from '../explorer-header';
import styles from '../explorer.module.css';

export const metadata: Metadata = {
  title: 'Research Methodology Library | Question42',
  description: 'Follow a worked investigation and find reproducible research exercises using the Question42 synthetic field.',
};

const exercises = [
  {
    field: 'Epistemology',
    question: 'How does one question give rise to another?',
    procedure: 'At Latest, compare S00007 and S00002. Read both records, then expand the directed path between them. Inspect the intermediate record, S00004, and check the recorded directions.',
    result: 'The path is S00007 → S00004 → S00002. The reverse direction has no path in this snapshot.',
    interpretation: 'The path describes how records refer to one another. A claim about what prompted a participant to ask would require their account or other direct evidence of the sequence of thought.',
  },
  {
    field: 'Sociology',
    question: 'Do common concerns emerge across different subject categories?',
    procedure: 'Isolate the S00002 group. In Measurements, read Categories and then compare S00002 with S00004. Compare the garden question S00002 with the transit question S00014 as a separate pair.',
    result: 'Eight garden questions carry eight category labels. The garden/transit pair shares enough words to score 0.50 at token similarity and has no recorded arrow between the pair.',
    interpretation: 'Check the original wording to distinguish a topic from a category label. Real evidence for a common concern would require a justified reading of participant records and a sampling plan.',
  },
  {
    field: 'Network science',
    question: 'How does a connected group develop over time?',
    procedure: 'Hold the focus at S00002. Set View through to January 2, 2024 and Compare with to January 1. Read the change table, then return to Latest.',
    result: 'The focus group grew from 2 to 7 questions and from 1 to 6 recorded arrows, while responses rose from 0 to 3.',
    interpretation: 'The timeline follows the group reachable at each date. New links can bring already submitted questions into view. Check submission and relationship timestamps before interpreting growth.',
  },
  {
    field: 'Linguistics',
    question: 'How are the six interrogatives distributed within a connected group?',
    procedure: 'Isolate S00002 at Latest. Run Recorded interrogative distribution, then inspect S00001 alongside the Unrecorded count.',
    result: 'What appears twice. Who, When, Where, Why and How appear once each. One label is unrecorded. S00001 begins with “Who” in the text.',
    interpretation: 'Keep participant-selected fields and wording separate. Filling the missing label from the sentence would change the measurement and require a declared annotation method.',
  },
  {
    field: 'Cognitive science',
    question: 'What relationships can be observed between questions and proposed answers?',
    procedure: 'Compare S00002 with S00006 and expand Responses for both. Read the original question, the answer field and the later entries as separate records.',
    result: 'S00002 has an original answer about comparing two soil observations and two later responses. S00006 has an empty original answer and two recorded responses.',
    interpretation: 'An empty answer field can coexist with later responses. The records support describing contributions and timing. A study of how a contributor revised their beliefs would need different evidence.',
  },
  {
    field: 'Philosophy',
    question: 'How do questions of Why and How relate within the field?',
    procedure: 'Compare the recorded Why at S00006 with the recorded How at S00005. Try both directions, then follow each chain toward S00001.',
    result: 'There is no directed path between the pair in either direction. Both can reach S00001, using different intermediate questions.',
    interpretation: 'The two questions share a reachable record. Compare the reasons and procedures in their original wording before proposing what the paths have in common.',
  },
  {
    field: 'Statistics',
    question: 'How do observed distributions change as the collection grows?',
    procedure: 'Use All matching questions at Latest and run Recorded interrogative distribution on the 100-question fixture. Repeat with 1,000 questions. Divide each Unrecorded count by its dataset size.',
    result: 'Unrecorded shifts from 8 of 100 (8%) to 77 of 1,000 (7.7%). The recorded What count changes from 15 of 100 to 154 of 1,000.',
    interpretation: 'These fixtures are two sizes of a fixed generator. Comparing them illustrates counts and proportions. A participation study would require actual dated cohorts and an account of changes in who submitted questions.',
  },
];

const figures = [
  { file: 'complete-field', title: 'Observe the whole field', caption: '100 questions and 64 recorded arrows. Start by comparing the groups with the isolated dots.',
    alt: 'Synthetic field with separated groups of gold arrows and several unconnected question dots.' },
  { file: 'garden-group', title: 'Isolate the garden group', caption: 'Eight questions and seven recorded arrows. The field fits the selected group so its individual connections are easier to read.',
    alt: 'Eight colored dots with seven gold arrows in a connected garden-question group centered on S00002.' },
  { file: 'comparison-layers', title: 'Overlay word similarity', caption: 'At 0.25, eleven dashed similarities appear alongside the same seven recorded arrows.',
    alt: 'The same garden group with seven solid gold recorded arrows and eleven dashed pink derived links.' },
];

export default function MethodologyPage() {
  return <><ExplorerHeader /><main className={`${styles.explorer} ${styles.methodology}`}>
    <header className={styles.masthead}>
      <div><h1>Research methodology library</h1><p>Follow a worked investigation, reproduce its result, or choose a question to investigate with the synthetic field.</p></div>
    </header>
    <section className={styles.panel} aria-labelledby="worked-investigation">
      <h2 id="worked-investigation">A worked investigation of convergence</h2>
      <p className={styles.guideQuestion}>{RESEARCH_QUESTION}</p>
      <p>Open the 100-question synthetic fixture to examine how recorded categories, original wording, and recorded arrows answer different parts of the question.</p>
      <div className={styles.guideActions}>
        <Link className={styles.primaryButton} href={GUIDE_URL} prefetch={false}>Start the guided investigation</Link>
        <DownloadReferencePackage />
      </div>
      <div className={styles.sequence}>{figures.map(({ file, title, caption, alt }) =>
        <figure key={file}>
          <a href={`/research-explorer-guide/${file}.png`} target="_blank" rel="noopener" aria-label={`Enlarge: ${title} (new tab)`}>
            <Image src={`/research-explorer-guide/${file}.png`} alt={alt} width={814} height={460} sizes="(max-width: 640px) 95vw, 380px" unoptimized />
          </a>
          <figcaption><strong>{title}</strong>{caption}</figcaption>
        </figure>)}</div>
      <div className={styles.legend}><span><i className={styles.edgeKey} aria-hidden="true" />Recorded relationships</span><span><i className={styles.derivedKey} aria-hidden="true" />Derived similarities</span></div>
      <details>
        <summary>Read the full worked investigation</summary>
        <ol>{STAGE_ORDER.map(id => {
          const step = STAGES[id];
          return <li key={id}><h3>{step.title}</h3>
            <p><strong>Inquiry.</strong> {step.inquiry}</p><p><strong>Procedure.</strong> {step.procedure}</p>
            <p><strong>Example result.</strong> {step.observation}</p><p><strong>Next inquiry.</strong> {step.next}</p>
          </li>;
        })}</ol>
      </details>
      <p><strong>Interpretation.</strong> The apparent cross-category convergence occurs within a generated gardening topic. Word overlap also appears across generated topics. The synthetic template and relationships let us test the method while leaving the question about common human concerns open.</p>
      <p><strong>Reproduction.</strong> The reference package contains the stock fixture <code>question42-fixture@1</code>, selected question IDs, measurement results, method versions, thresholds, and notes. Open it with <strong>Save &amp; export → Open investigation package</strong>. The reference verifies the 0.25 similarity run and label propagation at a 20-round cap. The notes preserve the 0.45 sensitivity result.</p>
    </section>
    <section className={styles.panel} aria-labelledby="practice-investigations">
      <h2 id="practice-investigations">Choose a research exercise</h2>
      <p>Start at Latest in the 100-question fixture with filters cleared unless the exercise calls for a different selection.</p>
      <Link className={styles.textButton} href="/research-explorer?dataset=synthetic-100" target="_blank" rel="noopener" prefetch={false}>Open the practice field (new tab)</Link>
      <div className={styles.exerciseList}>{exercises.map(exercise =>
        <article key={exercise.field} aria-label={exercise.field}><h3>{exercise.field}</h3>
          <p className={styles.exerciseQuestion}>{exercise.question}</p>
          <p><strong>Procedure.</strong> {exercise.procedure}</p>
          <p><strong>Example result.</strong> {exercise.result}</p>
          <p><strong>Interpretation.</strong> {exercise.interpretation}</p>
        </article>)}</div>
    </section>
    <section className={styles.panel} aria-labelledby="document-method">
      <h2 id="document-method">Document a reproducible investigation</h2>
      <ol>
        <li>State the research question and the dataset reference, including its ID, digest, and scope.</li>
        <li>Record the selection rules, dates, measurement definitions, method versions, and parameter values.</li>
        <li>Keep the observations, computed results, and visualizations alongside your interpretation and its limits.</li>
        <li>Reopen the permitted export and check the reported reproduction status before sharing it. Keep public exchange exports aggregate and keep participant records out of shared packages.</li>
      </ol>
    </section>
  </main></>;
}
