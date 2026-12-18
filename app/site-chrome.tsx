import Link from "next/link";

export function Mark() {
  return <span className="mark" aria-hidden="true"><i/><i/><i/><i/><i/><i/></span>;
}

export function SiteFooter() {
  return (
    <footer>
      <Link className="brand footer-brand" href="/" aria-label="Question42 home">
        <Mark/><span>question<span className="brand42">42</span></span>
      </Link>
      <span>Based on Bruce Tisler’s 2002 project.</span>
    </footer>
  );
}
