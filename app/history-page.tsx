import type { ReactNode } from "react";
import Link from "next/link";
import { SiteHeader } from "./site-chrome";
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
      <SiteHeader section="history" />
      <main>
        <article>
          <header className={styles.hero}>
            <div className={styles.heroContent}>
              <h1>{title}</h1>
              {lead}
            </div>
          </header>
          <div className={styles.content}>{children}<p><Link href={alternate.href}>{alternate.label}</Link></p></div>
        </article>
      </main>
    </>
  );
}
