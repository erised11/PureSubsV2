import { useLibraryStore, type LibraryItem, type SecondaryTrack } from '../store/libraryStore';
import { parseSubtitles } from './parse';
import { deleteReplacedFile, pickSubtitleFile, readSubtitleFile, saveSubtitleFile } from './storage';
import { ALIGN_VERSION, chooseMapping } from './trackAlign';
import type { Cue } from './types';

export class InvalidSubtitleError extends Error {}

type NewItemMeta = Omit<
  LibraryItem,
  'fileUri' | 'durationMs' | 'addedAt' | 'updatedAt' | 'positionMs' | 'offsetMs' | 'secondary'
>;

/** A translation file to attach: its text, language and where it came from. */
export interface TranslationInput {
  content: string;
  language: string;
  release: string;
}

function parseOrThrow(content: string): Cue[] {
  const cues = parseSubtitles(content);
  if (cues.length === 0) throw new InvalidSubtitleError("That file doesn't contain any readable subtitles.");
  return cues;
}

/** Translation files sit next to the main one, one per language. */
const translationFileId = (itemId: string, language: string) => `${itemId}--tr-${language || 'xx'}`;

async function buildTranslation(itemId: string, mainCues: Cue[], t: TranslationInput): Promise<SecondaryTrack> {
  const cues = parseOrThrow(t.content);
  // Different releases are often shifted or stretched: work out the mapping once, here.
  const mapping = chooseMapping(mainCues, cues);
  const fileUri = await saveSubtitleFile(translationFileId(itemId, t.language), t.content);
  return { language: t.language, release: t.release, fileUri, ...mapping, alignVersion: ALIGN_VERSION };
}

/**
 * Validate, store on device and register a subtitle in the library, optionally with a translation
 * track. Returns the library item.
 */
export async function addSubtitleToLibrary(
  content: string,
  meta: NewItemMeta,
  translation?: TranslationInput,
): Promise<LibraryItem> {
  const cues = parseOrThrow(content);
  const secondary = translation ? await buildTranslation(meta.id, cues, translation) : undefined;
  const fileUri = await saveSubtitleFile(meta.id, content);
  const previous = useLibraryStore.getState().items[meta.id];
  const item = useLibraryStore.getState().add({ ...meta, fileUri, durationMs: cues[cues.length - 1].end, secondary });
  deleteReplacedFile(previous?.fileUri, item.fileUri);
  deleteReplacedFile(previous?.secondary?.fileUri, item.secondary?.fileUri);
  return item;
}

/** Attach (or replace) the translation track of an existing library item. */
export async function setTranslation(itemId: string, translation: TranslationInput): Promise<SecondaryTrack> {
  const item = useLibraryStore.getState().items[itemId];
  if (!item) throw new Error('This item is no longer in your library.');
  const mainCues = parseSubtitles(await readSubtitleFile(item.fileUri));
  const track = await buildTranslation(itemId, mainCues, translation);
  useLibraryStore.getState().setSecondary(itemId, track);
  deleteReplacedFile(item.secondary?.fileUri, track.fileUri);
  return track;
}

/** Pick an .srt/.vtt from Files and use it as the translation of `itemId`. Null if cancelled. */
export async function importTranslation(itemId: string, language: string): Promise<SecondaryTrack | null> {
  const picked = await pickSubtitleFile();
  if (!picked) return null;
  return setTranslation(itemId, { content: picked.content, language, release: picked.name });
}

type ImportMeta = Partial<NewItemMeta>;

/**
 * Pick an .srt/.vtt from Files and add it. Pass `meta` to attach it to a known title.
 * Returns null if the user cancelled.
 */
export async function importLocalSubtitle(meta: ImportMeta = {}): Promise<LibraryItem | null> {
  const picked = await pickSubtitleFile();
  if (!picked) return null;
  const title =
    picked.name
      .replace(/\.(srt|vtt|txt)$/i, '')
      .replace(/[._]+/g, ' ')
      .trim() || 'Imported subtitles';
  return addSubtitleToLibrary(picked.content, {
    id: `local-${Date.now()}`,
    title,
    release: picked.name,
    language: '',
    source: 'import',
    ...meta,
  });
}
