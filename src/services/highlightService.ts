import { createStore, del, get, set } from 'idb-keyval';
import type { Highlight } from '../types/highlight';

// One entry per book (and per view: a PDF's page view and Text view anchor
// highlights differently, so they're kept apart).
const store = createStore('folio-highlights', 'highlights');

export async function loadHighlights(key: string): Promise<Highlight[]> {
  return (await get<Highlight[]>(key, store)) ?? [];
}

export async function saveHighlights(key: string, highlights: Highlight[]): Promise<void> {
  await set(key, highlights, store);
}

export async function forgetHighlights(keys: string[]): Promise<void> {
  await Promise.all(keys.map((key) => del(key, store)));
}
