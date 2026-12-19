import { readQuery, researchMode } from '../storage';
import { publicationHead, readActualRelease } from './actual-release';
import { isActualRelease } from './observations';
import { getRelease } from './releases';

export async function getPublicHead() {
  return researchMode() === 'public' ? publicationHead(readQuery()) : null;
}

export async function getDataset(id: string) {
  if (!isActualRelease(id)) return getRelease(id);
  return researchMode() === 'public' ? readActualRelease(readQuery(), id) : null;
}
