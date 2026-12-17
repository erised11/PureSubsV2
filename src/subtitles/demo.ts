/** A short original script so the viewer can be tried without downloading anything. */
const LINES: [number, number, string][] = [
  [2.0, 5.0, 'Welcome to PureSubs.'],
  [5.5, 9.5, 'These subtitles are running on your phone,\nnot on the big screen.'],
  [10.0, 14.0, 'Tap “Aa” to change the font, size, color and how many lines you see.'],
  [14.5, 18.5, 'Try limiting the words per screen: long lines will split into smaller pieces.'],
  [19.0, 23.0, '<i>Italic lines, like a voice on the radio, stay italic.</i>'],
  [23.5, 27.5, 'If the subtitles run late, tap plus. If they run early, tap minus.'],
  [28.0, 32.0, 'The offset you set is saved for each title.'],
  [32.5, 37.0, 'In the development build, “Sync to audio” listens for a few seconds…'],
  [37.5, 42.0, '…and jumps the subtitles to exactly where the movie is.'],
  [42.5, 46.5, 'No audio leaves your phone. The matching happens on-device.'],
  [47.0, 51.0, 'Tap-to-sync works anywhere: wait for a line, then tap when you hear it.'],
  [51.5, 55.5, 'The screen stays awake while you watch.'],
  [56.0, 60.0, 'Enjoy the movie.'],
];

function ts(sec: number): string {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const r = ms % 1000;
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
}

export const DEMO_SRT = LINES.map(([a, b, t], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${t}\n`).join('\n');

export const DEMO_META = {
  id: 'demo',
  title: 'PureSubs demo',
  subtitle: 'A one-minute tour of the viewer',
  release: 'Built-in demo',
  language: 'en',
  source: 'demo' as const,
};
