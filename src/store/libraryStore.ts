import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { registerScopedStore, scopedStorage } from './accountScope';
import type { MediaType } from '../api/tmdb';
import type { TrackMapping } from '../subtitles/trackAlign';

/** The translation track shown under the main one. Its time is the main track's time mapped through scale/shift. */
export interface SecondaryTrack extends TrackMapping {
  language: string;
  release: string;
  fileUri: string;
  /** False when automatic alignment wasn't sure; the viewer suggests checking the timing. */
  confident: boolean;
  /**
   * Which aligner produced the mapping. Tracks from before version 2 (one offset for the whole film)
   * are re-aligned once when opened.
   */
  alignVersion?: number;
}

export interface LibraryItem {
  id: string;
  title: string;
  /** e.g. "S1 · E3 · Pilot" for episodes. */
  subtitle?: string;
  tmdbId?: number;
  type?: MediaType;
  season?: number;
  episode?: number;
  /** Framerate of the main file, when known; helps pick a matching translation. */
  fps?: number | null;
  posterPath?: string | null;
  backdropPath?: string | null;
  release: string;
  /** Language of the main track (the one being learned, matched by auto-sync). */
  language: string;
  /** Optional translation track. */
  secondary?: SecondaryTrack;
  /** Hide the translation line for this title. */
  hideSecondary?: boolean;
  /** Starred: kept at the top of the library. */
  favorite?: boolean;
  /** How it got here. Imported files need Plus for auto-sync. Missing on items saved before accounts. */
  source?: 'download' | 'import' | 'demo';
  /** Where the main .srt lives on device. */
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
  setSecondary: (id: string, track: SecondaryTrack | null) => void;
  /** Move the translation's timing by `deltaMs` (adds to the stored value, so rapid taps all count). */
  nudgeSecondary: (id: string, deltaMs: number) => void;
  setHideSecondary: (id: string, hide: boolean) => void;
  setFavorite: (id: string, favorite: boolean) => void;
  remove: (id: string) => void;
}

type SetLibrary = (fn: (s: LibraryStore) => Partial<LibraryStore> | LibraryStore) => void;

function patch(set: SetLibrary, id: string, changes: Partial<LibraryItem>) {
  set((s) => {
    const it = s.items[id];
    if (!it) return s;
    return { items: { ...s.items, [id]: { ...it, ...changes } } };
  });
}

export const useLibraryStore = create<LibraryStore>()(
  persist(
    (set, get) => ({
      items: {},
      add: (item) => {
        const now = Date.now();
        const existing = get().items[item.id];
        // Re-adding a title (e.g. a different release) keeps its watch progress, offset and translation.
        const full: LibraryItem = {
          ...item,
          secondary: item.secondary ?? existing?.secondary,
          hideSecondary: item.hideSecondary ?? existing?.hideSecondary,
          favorite: item.favorite ?? existing?.favorite,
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
      setSecondary: (id, track) => patch(set, id, { secondary: track ?? undefined }),
      nudgeSecondary: (id, deltaMs) =>
        set((s) => {
          const sec = s.items[id]?.secondary;
          if (!sec) return s;
          // A manual adjustment means the user has checked it.
          const secondary = { ...sec, shiftMs: sec.shiftMs + deltaMs, confident: true };
          return { items: { ...s.items, [id]: { ...s.items[id], secondary } } };
        }),
      setHideSecondary: (id, hide) => patch(set, id, { hideSecondary: hide }),
      setFavorite: (id, favorite) => patch(set, id, { favorite }),
      remove: (id) =>
        set((s) => {
          const { [id]: _removed, ...rest } = s.items;
          return { items: rest };
        }),
    }),
    {
      name: 'puresubs-library',
      storage: createJSONStorage(() => scopedStorage),
      // Loaded per account by activateAccount().
      skipHydration: true,
    },
  ),
);
registerScopedStore(useLibraryStore);

/** Most recently used first. */
export function sortedItems(items: Record<string, LibraryItem>): LibraryItem[] {
  return Object.values(items).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Starred items first, then most recently used. */
export function libraryOrder(items: Record<string, LibraryItem>): LibraryItem[] {
  return sortedItems(items).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite));
}

/** Items started but not finished (between 1% and 97%). */
export function inProgress(items: Record<string, LibraryItem>): LibraryItem[] {
  return sortedItems(items).filter((i) => {
    if (!i.durationMs) return false;
    const p = i.positionMs / i.durationMs;
    return p > 0.01 && p < 0.97;
  });
}
