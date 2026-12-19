import Link from "next/link";

export const repository = "https://github.com/btisler-DS/Question42";
export const quantumInquiry = "https://quantuminquiry.org/";
export const researchLicense = "https://creativecommons.org/licenses/by/4.0/";

const gitRevision = process.env.VERCEL_GIT_COMMIT_SHA;
const revision = gitRevision && /^[0-9a-f]{40}$/i.test(gitRevision) ? gitRevision : undefined;
export const deployedSource = revision ? `${repository}/tree/${revision}` : undefined;
export const softwareLicense = `${repository}/blob/${revision ?? "main"}/LICENSE`;

export function Mark() {
  return <span className="mark" aria-hidden="true"><i/><i/><i/><i/><i/><i/></span>;
}

export function SiteHeader({ section }: { section: 'exchange' | 'history' | 'observatory' | 'participation' }) {
  return <header className="topbar"><div className="nav-wrap">
    <Link className="brand" href="/" aria-label="Question42.net home"><Mark/><span>question<span className="brand42">42</span><small>.net</small></span></Link>
    <nav className="primary-nav" aria-label="Main navigation">
      <Link className="nav-link" href="/" aria-current={section === 'exchange' ? 'page' : undefined}>Question42 Exchange</Link>
      <Link className="nav-link" href="/2002-project" aria-current={section === 'history' ? 'page' : undefined}>The 2002 project</Link>
      <Link className="nav-link" href="/research-observatory" aria-current={section === 'observatory' ? 'page' : undefined} prefetch={false}>Research Observatory</Link>
    </nav>
    <Link className="nav-cta" href="/#begin-inquiry">Ask a question</Link>
  </div></header>;
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <Link className="brand footer-brand" href="/" aria-label="Question42 home">
        <Mark/><span>question<span className="brand42">42</span></span>
      </Link>
      <span>Based on Bruce Tisler’s 2002 project.</span>
      <nav aria-label="Footer">
        <Link href="/participation">Participation and data use</Link>
        <a href={quantumInquiry}>Quantum Inquiry</a>
        <a href={repository}>GitHub</a>
        <a href={softwareLicense}>License</a>
        <a href="mailto:info@question42.net">Contact</a>
      </nav>
    </footer>
  );
}
