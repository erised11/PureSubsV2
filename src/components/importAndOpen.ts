import { router } from 'expo-router';
import { Alert } from 'react-native';
import { importLocalSubtitle } from '../subtitles/library';

/** Pick a local .srt/.vtt, add it to the library and open the viewer. */
export async function importAndOpen(meta?: Parameters<typeof importLocalSubtitle>[0]) {
  try {
    const item = await importLocalSubtitle(meta);
    if (item) router.push({ pathname: '/viewer/[id]', params: { id: item.id } });
  } catch (e) {
    Alert.alert('Import failed', e instanceof Error ? e.message : 'Could not read that file.');
  }
}
