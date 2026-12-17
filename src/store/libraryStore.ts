import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { MediaType } from '../api/tmdb';

export interface LibraryItem {
  id: string;
  title: string;
  /** e.g. "S1 · E3 · Pilot" for episodes. */
  subtitle?: string;
  tmdbId?: number;
  type?: MediaType;
  posterPath?: string | null;
  backdropPath?: string | null;
  release: string;
  language: string;
  /** How it got here. Imported files need Plus for auto-sync. Missing on items saved before accounts. */
  source?: 'download' | 'import' | 'demo';
  /** Where the .srt lives on device. */
  fileUri: string;
  durationMs: number;
  positionMs: number;
  offsetMs: number;
  addedAt: number;
  updatedAt: number;
}

interface LibraryStore {
  items: Record<string, LibraryItem>;
  add: (item: Omit<LibraryItem, 'addedAt' | 'updatedAt' | 'positionMs' | 'offsetMs'>) => LibraryItem;
  saveProgress: (id: string, positionMs: number, offsetMs: number) => void;
  remove: (id: string) => void;
}

export const useLibraryStore = create<LibraryStore>()(
  persist(
    (set, get) => ({
      items: {},
      add: (item) => {
        const now = Date.now();
        const existing = get().items[item.id];
        // Re-adding a title (e.g. a different release) keeps its watch progress and offset.
        const full: LibraryItem = {
          ...item,
          positionMs: existing?.positionMs ?? 0,
          offsetMs: existing?.offsetMs ?? 0,
          addedAt: existing?.addedAt ?? now,
          updatedAt: now,
        };
        set((s) => ({ items: { ...s.items, [item.id]: full } }));
        return full;
      },
      saveProgress: (id, positionMs, offsetMs) =>
        set((s) => {
          const it = s.items[id];
          if (!it) return s;
          return { items: { ...s.items, [id]: { ...it, positionMs, offsetMs, updatedAt: Date.now() } } };
        }),
      remove: (id) =>
        set((s) => {
          const { [id]: _removed, ...rest } = s.items;
          return { items: rest };
        }),
    }),
    { name: 'puresubs-library', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** Most recently used first. */
export function sortedItems(items: Record<string, LibraryItem>): LibraryItem[] {
  return Object.values(items).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Items started but not finished (between 1% and 97%). */
export function inProgress(items: Record<string, LibraryItem>): LibraryItem[] {
  return sortedItems(items).filter((i) => {
    if (!i.durationMs) return false;
    const p = i.positionMs / i.durationMs;
    return p > 0.01 && p < 0.97;
  });
}
