import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateAccount, useAccountScope } from '../accountScope';
import { useFavoritesStore } from '../favoritesStore';
import { usePrefsStore } from '../prefsStore';

const movie = (id: number) => ({ id, type: 'movie' as const, title: `Film ${id}`, year: '2020', posterPath: null, rating: 7 });
const favs = () => Object.keys(useFavoritesStore.getState().titles);
/** Store writes are async (fire-and-forget); let them land. */
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('account scope', () => {
  beforeAll(async () => {
    // Data saved before accounts were kept apart, under the bare store name.
    await AsyncStorage.setItem(
      'puresubs-prefs',
      JSON.stringify({ state: { learningLanguage: 'fr', onboarded: true }, version: 1 }),
    );
  });

  it('gives unscoped data to whoever is there first, then forgets the old key', async () => {
    await activateAccount(null);
    expect(useAccountScope.getState()).toEqual({ scope: 'guest', ready: true });
    expect(usePrefsStore.getState()).toMatchObject({ learningLanguage: 'fr', onboarded: true });
    expect(await AsyncStorage.getItem('puresubs-prefs')).toBeNull();
    expect(await AsyncStorage.getItem('puresubs-prefs:guest')).not.toBeNull();
  });

  it('lets the first account to sign in take over the guest data', async () => {
    useFavoritesStore.getState().toggleTitle(movie(1));
    await flush();
    await activateAccount('alice');
    expect(useAccountScope.getState().scope).toBe('alice');
    expect(favs()).toEqual(['movie-1']);
    expect(usePrefsStore.getState().onboarded).toBe(true);
  });

  it('starts fresh (onboarding again) after signing out, and for a second user', async () => {
    await activateAccount(null);
    expect(favs()).toEqual([]);
    expect(usePrefsStore.getState().onboarded).toBe(false);

    usePrefsStore.getState().completeOnboarding();
    useFavoritesStore.getState().toggleTitle(movie(2));
    await flush();
    await activateAccount('bob');
    // Bob had nothing here, so he gets what was set up while signed out.
    expect(favs()).toEqual(['movie-2']);
  });

  it('keeps each account’s data apart when switching back', async () => {
    await activateAccount('alice');
    expect(favs()).toEqual(['movie-1']);
    expect(usePrefsStore.getState().learningLanguage).toBe('fr');

    await activateAccount('bob');
    expect(favs()).toEqual(['movie-2']);
    expect(usePrefsStore.getState().learningLanguage).toBe('en');
  });

  it('does not hand guest data to an account that already has its own', async () => {
    await activateAccount(null);
    useFavoritesStore.getState().toggleTitle(movie(3));
    await flush();
    await activateAccount('alice');
    expect(favs()).toEqual(['movie-1']);
    await activateAccount(null);
    expect(favs()).toEqual(['movie-3']);
  });
});
