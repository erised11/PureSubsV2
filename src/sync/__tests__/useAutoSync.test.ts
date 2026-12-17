import { act, renderHook } from '@testing-library/react-native';
import type { Cue } from '../../subtitles/types';
import type { Transcriber } from '../transcriber';
import { unavailableTranscriber } from '../transcriber';
import { useAutoSync } from '../useAutoSync';

const cues: Cue[] = [
  { index: 0, start: 60_000, end: 63_000, text: 'The captain never trusted the harbor master.', italic: false },
  { index: 1, start: 64_000, end: 67_000, text: 'Midnight is when the lantern signal comes.', italic: false },
  { index: 2, start: 68_000, end: 71_000, text: 'Bring the silver letter to the station.', italic: false },
];

function fakeTranscriber(segments: { text: string; start: number; end: number }[], startedAt = 1_000_000): Transcriber {
  return {
    isAvailable: () => true,
    prepare: jest.fn(async (p) => p?.(1)),
    listen: jest.fn(async () => ({ segments, startedAt })),
  };
}

describe('useAutoSync', () => {
  it('reports unavailable without native support', async () => {
    const onSynced = jest.fn();
    const { result } = await renderHook(() =>
      useAutoSync({ cues, getMediaTime: () => 0, onSynced, transcriber: unavailableTranscriber }),
    );
    await act(() => result.current.start());
    expect(result.current.phase.kind).toBe('unavailable');
    expect(onSynced).not.toHaveBeenCalled();
  });

  it('aligns what was heard and applies the result', async () => {
    const onSynced = jest.fn();
    // Recording started 2 s before cue 0 (media 58 s); clock thought we were at 50 s.
    const t = fakeTranscriber([
      { text: 'the captain never trusted the harbor master', start: 2000, end: 5000 },
      { text: 'midnight is when the lantern signal comes', start: 6000, end: 9000 },
    ]);
    const { result } = await renderHook(() =>
      useAutoSync({ cues, getMediaTime: () => 50_000, onSynced, transcriber: t }),
    );
    await act(() => result.current.start());
    const phase = result.current.phase;
    expect(phase.kind).toBe('success');
    const [mediaAtWall, wall] = onSynced.mock.calls[0];
    expect(Math.abs(mediaAtWall - 58_000)).toBeLessThan(500);
    expect(wall).toBe(1_000_000);
    if (phase.kind === 'success') expect(Math.abs(phase.jumpMs - 8000)).toBeLessThan(500);
  });

  it('fails gracefully when nothing matches', async () => {
    const onSynced = jest.fn();
    const t = fakeTranscriber([
      { text: 'completely different conversation about cooking dinner', start: 0, end: 3000 },
    ]);
    const { result } = await renderHook(() => useAutoSync({ cues, getMediaTime: () => 0, onSynced, transcriber: t }));
    await act(() => result.current.start());
    expect(result.current.phase.kind).toBe('failed');
    expect(onSynced).not.toHaveBeenCalled();
  });

  it('fails with a helpful message when no speech was heard', async () => {
    const { result } = await renderHook(() =>
      useAutoSync({ cues, getMediaTime: () => 0, onSynced: jest.fn(), transcriber: fakeTranscriber([]) }),
    );
    await act(() => result.current.start());
    expect(result.current.phase).toEqual({
      kind: 'failed',
      reason: expect.stringMatching(/Didn't catch any dialogue/),
    });
  });
});
