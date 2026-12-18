import type { ReactNode } from "react";
import Link from "next/link";
import { Mark, SiteFooter } from "./site-chrome";
import styles from "./history.module.css";

export function HistoryPage({
  title, lead, alternate, children,
}: {
  title: string;
  lead?: ReactNode;
  alternate: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <>
      <header className="topbar">
        <div className="nav-wrap">
          <Link className="brand" href="/" aria-label="Question42.net home">
            <Mark/><span>question<span className="brand42">42</span><small>.net</small></span>
          </Link>
          <nav className="primary-nav" aria-label="Main navigation">
            <Link className="nav-link" href="/">Question42 exchange</Link>
            <Link className="nav-link" href={alternate.href}>{alternate.label}</Link>
          </nav>
          <Link className="nav-cta" href="/#begin-inquiry">Ask a question</Link>
        </div>
      </header>
      <main>
        <article>
          <header className={styles.hero}>
            <div className={styles.heroContent}>
              <h1>{title}</h1>
              {lead}
            </div>
          </header>
          <div className={styles.content}>{children}</div>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
