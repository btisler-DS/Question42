import { execFileSync } from 'node:child_process';
import { verifyAppendOnly, type Publication } from './releases.ts';

type RefChange = { role: 'researcher' | 'release-operator'; ref: string; prior: string; next: string };

// The host must derive the role from its authenticated access controls.
// A request payload or a Git author's identity is not a source of authorization.
export function verifyCanonicalRef(repository: string, change: RefChange, priorHash: string) {
  if (change.ref !== 'refs/heads/main') return;
  if (change.role !== 'release-operator') throw new Error('Only the release operator can update canonical main.');
  if (![change.prior, change.next].every(commit => /^[0-9a-f]{40}$/.test(commit) && !/^0+$/.test(commit))) {
    throw new Error('Canonical main cannot be created or removed through an append operation.');
  }
  try {
    execFileSync('git', ['-C', repository, 'merge-base', '--is-ancestor', change.prior, change.next], { stdio: 'ignore' });
  } catch { throw new Error('Canonical history can advance only by fast-forward.'); }
  const artifact = (ref: string): Publication => JSON.parse(execFileSync('git',
    ['-C', repository, 'show', `${ref}:publication.json`], { encoding: 'utf8', maxBuffer: 20_000_000 }));
  return verifyAppendOnly(artifact(change.prior), priorHash, artifact(change.next));
}
