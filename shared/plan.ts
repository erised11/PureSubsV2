// Pure plan/quota rules shared by the backend (Express) and the app (UI copy).
// Keep this file free of Node- or React Native-specific imports.

/** RevenueCat entitlement identifier that unlocks PureSubs Plus. */
export const PLUS_ENTITLEMENT = 'plus';

/**
 * Distinct titles (movie, or one TV episode) a free account can download per calendar month.
 * null = no limit (the current plan: downloads are free while the business model is decided).
 */
export const FREE_TITLES_PER_MONTH = null as number | null;

export interface TitleRef {
  type: 'movie' | 'tv';
  tmdbId: number;
  season?: number | null;
  episode?: number | null;
}

/** One key per movie or per TV episode. Re-downloading (other release/language) doesn't cost again. */
export function titleKey(t: TitleRef): string {
  return t.type === 'movie' ? `movie:${t.tmdbId}` : `tv:${t.tmdbId}:s${t.season ?? 0}e${t.episode ?? 0}`;
}

/** Start of the current calendar month in UTC. */
export function monthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Calendar month in UTC as "YYYY-MM"; downloads are grouped by this key. */
export function monthKey(now: Date): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Start of next month in UTC, when free quota resets. */
export function nextMonthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export interface QuotaDecision {
  allowed: boolean;
  /** True when this download uses up one of the free titles. */
  consumesFreeTitle: boolean;
  /** Free titles left this month after this download (Infinity for Plus or when there's no limit). */
  remaining: number;
}

/**
 * Can this user download this title now?
 * @param titlesThisMonth distinct title keys already downloaded this calendar month
 */
export function decideDownload(
  isPlus: boolean,
  titlesThisMonth: string[],
  key: string,
  limit: number | null = FREE_TITLES_PER_MONTH,
): QuotaDecision {
  if (isPlus || limit === null) return { allowed: true, consumesFreeTitle: false, remaining: Infinity };
  const used = new Set(titlesThisMonth);
  if (used.has(key)) {
    return { allowed: true, consumesFreeTitle: false, remaining: Math.max(0, limit - used.size) };
  }
  const left = limit - used.size;
  if (left <= 0) return { allowed: false, consumesFreeTitle: false, remaining: 0 };
  return { allowed: true, consumesFreeTitle: true, remaining: left - 1 };
}

/** Is a stored subscription row active right now? */
export function isActive(expiresAt: string | null | undefined, now: Date): boolean {
  if (expiresAt === undefined) return false;
  if (expiresAt === null) return true; // lifetime / non-expiring
  return new Date(expiresAt).getTime() > now.getTime();
}
