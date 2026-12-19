import type { Metadata } from 'next';
import { SiteHeader } from '../site-chrome';
import { EMPTY_COHORT, parseCohort, SYNTHETIC_RELEASES } from '../../lib/observatory/observations';
import { Observatory } from './observatory';

export const metadata: Metadata = {
  title: 'Research Observatory | Question42',
  description: 'Discover a dataset, examine original observations and reproduce an investigation.',
};

export default async function ObservatoryPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const release = SYNTHETIC_RELEASES.find(item => item === params.dataset) ?? SYNTHETIC_RELEASES[0];
  const selection = new URLSearchParams();
  for (const key of Object.keys(EMPTY_COHORT)) if (typeof params[key] === 'string') selection.set(key, params[key]);
  let initial = EMPTY_COHORT;
  try { initial = parseCohort(selection); } catch { /* The form starts at the unfiltered release for invalid URL filters. */ }
  return <>
    <SiteHeader section="observatory" />
    <Observatory key={release + JSON.stringify(initial)} initialRelease={release} initialCohort={initial} />
  </>;
}
