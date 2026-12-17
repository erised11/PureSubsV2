import { useLibraryStore, type LibraryItem } from '../store/libraryStore';
import { parseSubtitles } from './parse';
import { pickSubtitleFile, saveSubtitleFile } from './storage';

export class InvalidSubtitleError extends Error {}

/** Validate, store on device and register a subtitle in the library. Returns the library item. */
export async function addSubtitleToLibrary(
  content: string,
  meta: Omit<LibraryItem, 'fileUri' | 'durationMs' | 'addedAt' | 'updatedAt' | 'positionMs' | 'offsetMs'>,
): Promise<LibraryItem> {
  const cues = parseSubtitles(content);
  if (cues.length === 0) throw new InvalidSubtitleError("That file doesn't contain any readable subtitles.");
  const fileUri = await saveSubtitleFile(meta.id, content);
  return useLibraryStore.getState().add({ ...meta, fileUri, durationMs: cues[cues.length - 1].end });
}

type ImportMeta = Partial<
  Omit<LibraryItem, 'fileUri' | 'durationMs' | 'addedAt' | 'updatedAt' | 'positionMs' | 'offsetMs'>
>;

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
