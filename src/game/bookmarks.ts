import type { SeedBookmark } from './types';

const STORAGE_KEY = 'suoi_lang_bookmarks_v1';

export function loadBookmarks(seed: string): SeedBookmark[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const all = JSON.parse(raw) as SeedBookmark[];
    if (!Array.isArray(all)) return [];
    return all.filter((b) => b && b.seed === seed).slice(0, 24);
  } catch {
    return [];
  }
}

export function saveBookmark(entry: SeedBookmark): SeedBookmark[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const all: SeedBookmark[] = raw ? (JSON.parse(raw) as SeedBookmark[]) : [];
    const next = [entry, ...all.filter((b) => b.id !== entry.id)].slice(0, 80);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next.filter((b) => b.seed === entry.seed).slice(0, 24);
  } catch {
    return [entry];
  }
}

export function deleteBookmark(seed: string, id: string): SeedBookmark[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const all: SeedBookmark[] = raw ? (JSON.parse(raw) as SeedBookmark[]) : [];
    const next = all.filter((b) => b.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next.filter((b) => b.seed === seed).slice(0, 24);
  } catch {
    return [];
  }
}
