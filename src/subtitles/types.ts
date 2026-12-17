/** One subtitle cue. Times are in milliseconds from the start of the media. */
export interface Cue {
  index: number;
  start: number;
  end: number;
  /** Plain text with formatting tags removed; lines joined with "\n". */
  text: string;
  /** True when the whole cue was wrapped in <i>…</i> (e.g. off-screen voice). */
  italic: boolean;
}
