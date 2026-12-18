import { Directory, File, Paths } from 'expo-file-system';

function subsDir(): Directory {
  const dir = new Directory(Paths.document, 'subtitles');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/**
 * Filesystem-safe, unique name for a library id. Unique per save, so two accounts on the same phone
 * with the same title never share (or delete) each other's file.
 */
export function fileNameFor(id: string, now = Date.now()): string {
  const unique = `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `${id.replace(/[^a-zA-Z0-9_-]/g, '_')}-${unique}.srt`;
}

export async function saveSubtitleFile(id: string, content: string): Promise<string> {
  const file = new File(subsDir(), fileNameFor(id));
  await file.write(content);
  return file.uri;
}

export async function readSubtitleFile(uri: string): Promise<string> {
  return new File(uri).text();
}

export function deleteSubtitleFile(uri: string): void {
  const f = new File(uri);
  if (f.exists) f.delete();
}

/** Delete a file that's been replaced by a new one; never throws. */
export function deleteReplacedFile(oldUri: string | undefined, newUri: string | undefined): void {
  if (!oldUri || oldUri === newUri) return;
  try {
    deleteSubtitleFile(oldUri);
  } catch {}
}

/** Let the user pick an .srt/.vtt from the Files app. Returns its text and name, or null if cancelled. */
export async function pickSubtitleFile(): Promise<{ name: string; content: string } | null> {
  const DocumentPicker = await import('expo-document-picker');
  const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  const content = await new File(asset.uri).text();
  return { name: asset.name, content };
}
