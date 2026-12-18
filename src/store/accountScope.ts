import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { StateStorage } from 'zustand/middleware';

/**
 * Keeps each account's saved data (prefs and onboarding, library, favourites, phrases, styles) apart
 * on a shared phone. Every persisted store writes under `<name>:<scope>`, where scope is the signed-in
 * user's id, or `guest` when nobody is signed in. Changing user swaps every store over to that
 * user's data.
 *
 * Sign-in is only asked for at the first download, so people usually set things up as a guest first.
 * The first account to sign in on the phone with no data of its own here takes over the guest's data.
 */

export const GUEST_SCOPE = 'guest';

/** The minimum this module needs from a zustand store made with `persist`. */
interface ScopedStore {
  setState: (state: never, replace: true) => unknown;
  getInitialState: () => unknown;
  persist: { getOptions: () => { name?: string }; rehydrate: () => Promise<void> };
}

const stores: ScopedStore[] = [];
let scope = GUEST_SCOPE;
/**
 * No writes until the first scope is known, and none while switching: resetting a store to its
 * defaults must not overwrite anyone's saved data.
 */
let paused = true;

const keyFor = (name: string, s = scope) => `${name}:${s}`;

/** Storage for persisted stores that belong to the current account. Use with `skipHydration: true`. */
export const scopedStorage: StateStorage = {
  getItem: (name) => AsyncStorage.getItem(keyFor(name)),
  setItem: (name, value) => (paused ? undefined : AsyncStorage.setItem(keyFor(name), value)),
  removeItem: (name) => AsyncStorage.removeItem(keyFor(name)),
};

/** Register a persisted store so it follows the signed-in account. */
export function registerScopedStore(store: ScopedStore): void {
  stores.push(store);
  // Registered after an account was loaded: catch up now.
  if (!paused) store.persist.rehydrate().catch(() => {});
}

interface AccountScopeState {
  /** Whose data is loaded. */
  scope: string;
  /** False until that data has loaded (and while switching accounts). Gate first-run UI on this. */
  ready: boolean;
}

export const useAccountScope = create<AccountScopeState>()(() => ({ scope: GUEST_SCOPE, ready: false }));

const names = () => stores.map((s) => s.persist.getOptions().name!).filter(Boolean);

async function hasData(s: string): Promise<boolean> {
  const values = await AsyncStorage.multiGet(names().map((n) => keyFor(n, s)));
  return values.some(([, v]) => v != null);
}

/** Move every store's saved data from one place to another (skipping what isn't there). */
async function moveData(fromKey: (name: string) => string, toScope: string): Promise<void> {
  const ns = names();
  const values = await AsyncStorage.multiGet(ns.map(fromKey));
  const found = values.flatMap(([, v], i) => (v == null ? [] : [[ns[i], v] as const]));
  if (!found.length) return;
  await AsyncStorage.multiSet(found.map(([n, v]) => [keyFor(n, toScope), v]));
  await AsyncStorage.multiRemove(found.map(([n]) => fromKey(n)));
}

/** Before accounts were kept apart, data lived under the bare store name. It belongs to whoever is here now. */
async function migrateUnscoped(target: string): Promise<void> {
  const ns = names();
  const legacy = await AsyncStorage.multiGet(ns);
  if (!legacy.some(([, v]) => v != null)) return;
  if (await hasData(target)) await AsyncStorage.multiRemove(ns);
  else await moveData((n) => n, target);
}

async function activate(userId: string | null): Promise<void> {
  const next = userId || GUEST_SCOPE;
  if (useAccountScope.getState().ready && next === scope) return;
  paused = true;
  useAccountScope.setState({ ready: false });
  try {
    await migrateUnscoped(next);
    if (next !== GUEST_SCOPE && !(await hasData(next)) && (await hasData(GUEST_SCOPE))) {
      await moveData((n) => keyFor(n, GUEST_SCOPE), next);
    }
  } catch {
    // Storage hiccup: still load whatever this account has.
  }
  scope = next;
  for (const s of stores) s.setState(s.getInitialState() as never, true);
  paused = false;
  await Promise.all(stores.map((s) => s.persist.rehydrate().catch(() => {})));
  useAccountScope.setState({ scope: next, ready: true });
}

let queue: Promise<void> = Promise.resolve();

/**
 * Load this user's data into every registered store (null = signed out, the guest space). Calls run
 * one after another; the returned promise resolves once the data is in place.
 */
export function activateAccount(userId: string | null): Promise<void> {
  queue = queue.then(() => activate(userId));
  return queue;
}
