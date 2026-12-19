import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '../site-chrome';
import { DOWNLOAD_NOTICE, PARTICIPATION_NOTICE } from '../../lib/observatory/submission';
import styles from '../research-observatory/observatory.module.css';

export const metadata: Metadata = {
  title: 'Participation and data use | Question42',
  description: 'What Question42 records, what visitors can see, and what researchers can download.',
};

export default function ParticipationPage() {
  return <>
    <SiteHeader section="participation" />
    <main className={styles.page}>
      <header className={styles.intro}><h1>Participation and data use</h1>
        <p>Question42 records questions and the responses people contribute to them.</p>
      </header>
      <section className={styles.panel} aria-labelledby="contributions">
        <h2 id="contributions">Before you contribute</h2>
        <p>{PARTICIPATION_NOTICE}</p>
        <p>{DOWNLOAD_NOTICE}</p>
      </section>
      <section className={styles.panel} aria-labelledby="research-access">
        <h2 id="research-access">Browsing and downloading data</h2>
        <p>Visitors can browse contributions in the Exchange and download accepted participant observations from the Research Observatory. The catalogue labels the participant collection and the separate synthetic reference releases. Earlier project test contributions are excluded from the research collection.</p>
        <p>The software and research documentation licenses do not license participant contributions. Research releases describe the observations they contain, and analytical results are kept separate from the original records.</p>
        <p><Link href="/research-observatory">View the research catalogue</Link></p>
      </section>
    </main>
  </>;
}
