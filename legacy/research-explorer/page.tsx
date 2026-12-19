import type { Metadata } from 'next';
import { sizeFor } from '../../lib/explorer/investigations';
import type { DatasetChoice } from '../../lib/explorer/dataset';
import { ExplorerHeader } from './explorer-header';
import { Explorer } from './workspace';

export const metadata: Metadata = { title: 'Research Explorer | Question42', description: 'Inspect the recorded question network and reproduce research investigations.' };

export default async function ResearchExplorerPage({ searchParams }: { searchParams: Promise<{ dataset?: string; guide?: string }> }) {
  const params = await searchParams;
  const guided = params.guide === 'convergence';
  const dataset = params.dataset as DatasetChoice;
  const initialChoice = guided ? 'synthetic-100' : sizeFor(dataset) ? dataset : 'public';
  return <>
    <ExplorerHeader />
    <Explorer key={guided ? 'guided' : initialChoice} initialChoice={initialChoice} guided={guided} />
  </>;
}
