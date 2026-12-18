import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { registerScopedStore, scopedStorage } from './accountScope';
import type { TitleSummary } from '../api/tmdb';

/** A saved movie or show: enough to draw its poster and open it without another request. */
export type FavoriteTitle = Pick<TitleSummary, 'id' | 'type' | 'title' | 'year' | 'posterPath' | 'rating'> & {
  addedAt: number;
};

export const favoriteKey = (t: Pick<TitleSummary, 'id' | 'type'>) => `${t.type}-${t.id}`;

interface FavoritesStore {
  titles: Record<string, FavoriteTitle>;
  toggleTitle: (t: Pick<TitleSummary, 'id' | 'type' | 'title' | 'year' | 'posterPath' | 'rating'>) => boolean;
}

export const useFavoritesStore = create<FavoritesStore>()(
  persist(
    (set, get) => ({
      titles: {},
      /** Adds or removes the title; returns whether it is now a favourite. */
      toggleTitle: (t) => {
        const key = favoriteKey(t);
        if (get().titles[key]) {
          set((s) => {
            const { [key]: _removed, ...rest } = s.titles;
            return { titles: rest };
          });
          return false;
        }
        const fav: FavoriteTitle = {
          id: t.id,
          type: t.type,
          title: t.title,
          year: t.year,
          posterPath: t.posterPath,
          rating: t.rating,
          addedAt: Date.now(),
        };
        set((s) => ({ titles: { ...s.titles, [key]: fav } }));
        return true;
      },
    }),
    {
      name: 'puresubs-favorites',
      storage: createJSONStorage(() => scopedStorage),
      // Loaded per account by activateAccount().
      skipHydration: true,
    },
  ),
);
registerScopedStore(useFavoritesStore);

/** Newest first, shaped like search results so poster rails can show them. */
export function favoriteList(titles: Record<string, FavoriteTitle>): TitleSummary[] {
  return Object.values(titles)
    .sort((a, b) => b.addedAt - a.addedAt)
    .map((f) => ({ ...f, overview: '', backdropPath: null }));
}
