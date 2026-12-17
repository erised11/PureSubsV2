import { favoriteList, useFavoritesStore } from '../favoritesStore';
import { libraryOrder, type LibraryItem } from '../libraryStore';

const title = { id: 7, type: 'movie' as const, title: 'Roma', year: '2018', posterPath: null, rating: 7.7 };

describe('favorites', () => {
  beforeEach(() => useFavoritesStore.setState({ titles: {} }));

  it('toggles a title on and off', () => {
    expect(useFavoritesStore.getState().toggleTitle(title)).toBe(true);
    expect(favoriteList(useFavoritesStore.getState().titles)).toMatchObject([{ id: 7, title: 'Roma' }]);
    expect(useFavoritesStore.getState().toggleTitle(title)).toBe(false);
    expect(favoriteList(useFavoritesStore.getState().titles)).toEqual([]);
  });

  it('keeps starred subtitles at the top of the library', () => {
    const item = (id: string, updatedAt: number, favorite?: boolean) => ({ id, updatedAt, favorite }) as LibraryItem;
    const order = libraryOrder({ a: item('a', 3), b: item('b', 1, true), c: item('c', 2) }).map((i) => i.id);
    expect(order).toEqual(['b', 'a', 'c']);
  });
});
