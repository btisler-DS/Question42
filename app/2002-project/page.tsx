import type { Metadata } from "next";
import Link from "next/link";
import { INTERROGATIVES } from "../../lib/question42";
import { HistoryPage } from "../history-page";
import styles from "../history.module.css";
import { deployedSource, quantumInquiry, repository, researchLicense, softwareLicense } from "../site-chrome";

export const metadata: Metadata = {
  title: "The 2002 project | Question42",
  description: "Explore the research behind Question42 and what we might learn by bringing many people’s questions together.",
};

const examples = [
  { circumstance: "Considering a career change", question: "How do I talk to my manager about changing roles?" },
  { circumstance: "Caring for a parent", question: "Who can help me care for my father while I’m at work?" },
  { circumstance: "Facing a neighborhood flood", question: "Why does our street flood after every heavy rain?" },
];

const points = [[23, 27], [68, 23], [45, 56], [77, 60], [19, 79], [83, 88], [58, 84], [84, 36], [13, 42], [38, 88], [12, 60], [91, 73]];
const recordedLinks = [[0, 2], [1, 2], [1, 7], [2, 4], [2, 6]];
const stages = [
  { label: "Individual questions", caption: "Separate inquiries enter the collection.", count: 5, links: [] },
  { label: "Accumulating relationships", caption: "Participants record connections between some questions.", count: 8, links: recordedLinks },
  { label: "A larger field of inquiry", caption: "Multiple groups can form while some questions remain independent.", count: 12, links: [...recordedLinks, [0, 8], [8, 2], [4, 9], [3, 11], [5, 11]] },
];

export default function ResearchPage() {
  return (
    <HistoryPage
      title="What emerges when we bring our questions together?"
      lead={<><p className={styles.equation}><strong>4 + 2 = 6</strong></p><p>The answer is in the question itself.</p></>}
      alternate={{ href: "/original-concept", label: "Read the original concept" }}
    >
      <p>Between 2000 and 2002, Bruce Tisler began exploring the geometric properties of inquiry. His early studies examined spatial relationships, intersections, constraints, recursion and the six interrogatives.</p>
      <p>Question42 emerged during this period as an idea for gathering questions and examining the relationships between them.</p>
      <p>Today, this concept provides an opportunity to explore inquiry on a much larger scale.</p>

      <figure className={styles.figure} aria-labelledby="interrogatives-title">
        <figcaption>
          <strong id="interrogatives-title">4 + 2 = 6</strong>
          <p>Conceptual illustration of the six interrogatives, grouped as four and two.</p>
        </figcaption>
        <div className={styles.interrogatives}>
          <ul role="list" aria-label="Four W interrogatives">
            {INTERROGATIVES.slice(0, 4).map(word => <li key={word}>{word}</li>)}
          </ul>
          <span aria-hidden="true">+</span>
          <ul role="list" className={styles.gold} aria-label="How and Why">
            {INTERROGATIVES.slice(4).map(word => <li key={word}>{word}</li>)}
          </ul>
        </div>
      </figure>

      <section aria-labelledby="social-experiment">
        <h2 id="social-experiment">A social experiment</h2>
        <p>Every participant encounters the same question:</p>
        <blockquote><p><strong>What is the most important question you face today?</strong></p></blockquote>
        <p>The questions submitted arise from the individual circumstances, experiences and interests of each participant.</p>
        <p>In this sense, Question42 is both random and intentional. We can not predict which questions will appear, yet each question is chosen by someone for whom it has meaning.</p>
        <p>Participants may also encounter another person&apos;s question that inspires a new inquiry of their own.</p>

        <figure className={styles.figure} aria-labelledby="many-inquiries-title">
          <figcaption>
            <strong id="many-inquiries-title">One starting condition, many inquiries</strong>
            <p>Conceptual illustration using fictional example questions.</p>
          </figcaption>
          <p className={styles.startingQuestion}>What is the most important question you face today?</p>
          <ul role="list" className={styles.branches}>
            {examples.map(({ circumstance, question }) => (
              <li key={circumstance}>
                <span>{circumstance}</span>
                <p>{question}</p>
              </li>
            ))}
          </ul>
        </figure>
      </section>

      <section aria-labelledby="large-numbers">
        <h2 id="large-numbers">The significance of large numbers</h2>
        <p>As hundreds, thousands or potentially millions of questions accumulate, recurring patterns and relationships may become observable.</p>
        <p>The law of large numbers provides a mathematical foundation for investigating how certain aggregate measurements behave as observations accumulate. Question42 extends this curiosity into the relationships between questions themselves.</p>
        <ul>
          <li>Do certain forms of questions recur across different subjects?</li>
          <li>Do groups of unrelated people independently develop similar inquiries?</li>
          <li>How does one question give rise to another?</li>
          <li>How do the questions people consider important change over time?</li>
          <li>Can patterns within inquiry be identified and measured?</li>
        </ul>

        <figure className={styles.figure} aria-labelledby="emergence-title">
          <figcaption>
            <strong id="emergence-title">Emergence of relationships</strong>
            <p>Conceptual illustration. The dots and lines represent hypothetical questions and relationships.</p>
          </figcaption>
          <ol role="list" className={styles.stages}>
            {stages.map(({ label, caption, count, links }) => (
              <li key={label}>
                <div className={styles.stageArt} aria-hidden="true">
                  {links.map(([start, end]) => {
                    const [x, y] = points[start];
                    const dx = points[end][0] - x;
                    // Express vertical offsets in units of the 8:5 diagram's width.
                    const dy = (points[end][1] - y) * (5 / 8);
                    return <span key={start + ":" + end} className={styles.edge} style={{
                      left: `${x}%`, top: `${y}%`, width: `${Math.hypot(dx, dy)}%`, transform: `rotate(${Math.atan2(dy, dx)}rad)`,
                    }}/>;
                  })}
                  {points.slice(0, count).map(([x, y]) => (
                    <span key={`${x},${y}`} className={styles.point} style={{ left: `${x}%`, top: `${y}%` }}/>
                  ))}
                </div>
                <strong>{label}</strong>
                <p>{caption}</p>
              </li>
            ))}
          </ol>
        </figure>
      </section>

      <section aria-labelledby="scientific-inquiry">
        <h2 id="scientific-inquiry">A broader scientific inquiry</h2>
        <p>Question42 intersects with several contemporary areas of research:</p>
        <ul>
          <li><strong>Cognitive science:</strong> How people formulate questions, express curiosity and seek understanding.</li>
          <li><strong>Network science:</strong> How patterns and relationships emerge among large numbers of connected objects.</li>
          <li><strong>Computational social science:</strong> How individual behavior contributes to collective phenomena.</li>
          <li><strong>Collective intelligence:</strong> How individual contributions participate in the development of collective knowledge.</li>
          <li><strong>Epistemology:</strong> How inquiry contributes to the formation of knowledge.</li>
        </ul>
        <p>The research also continues through Geometric Inquiry Theory (GIT) and Relational Observation Clustering (ROC), which investigate the structure and computational measurement of inquiry.</p>
      </section>

      <section aria-labelledby="open-science">
        <h2 id="open-science">An open-science project</h2>
        <p>Question42 is conceived as an open scientific investigation. Its purpose is to make the study of inquiry accessible to participants, researchers and anyone interested in examining how questions relate to one another.</p>
        <p>The project&apos;s intention is to make its source code, research methods and published findings available for examination, discussion and evaluation.</p>
        <p>The application code is available in the public <a href={repository}>Question42 source repository on GitHub</a> under the <a href={softwareLicense}>GNU Affero General Public License v3.0 only</a>.{deployedSource && <> <a href={deployedSource}>Source for this deployed version</a>.</>}</p>
        <p>The original Question42 historical account, research overview and three conceptual illustrations are available under <a href={researchLicense}>Creative Commons Attribution 4.0 International</a>, with attribution to Bruce Tisler.</p>
        <p>Your participation contributes to a growing collection of human inquiry. The <Link href="/participation">participation and data-use notice</Link> explains public visibility and research downloads.</p>
        <p>Participant submissions and display names are outside the software and research licenses.</p>
        <p>What might we discover about ourselves when we can observe the questions we collectively ask?</p>
        <p>Explore the broader research program at <a href={quantumInquiry}>Quantum Inquiry</a>.</p>
      </section>

      <section aria-labelledby="references">
        <h2 id="references">Research references</h2>
        <ul>
          <li><a href="https://arxiv.org/abs/2405.20318v2">Analyzing Human Questioning Behavior and Causal Curiosity through Natural Queries (NatQuest)</a></li>
          <li><a href="https://doi.org/10.1111/cogs.13253">The Multifaceted Role of Self-Generated Question Asking in Curiosity-Driven Learning</a></li>
        </ul>
      </section>
    </HistoryPage>
  );
}
