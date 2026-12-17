import { defaultTrackLanguages, subtitleCodeForIso } from '../defaults';

describe('subtitleCodeForIso', () => {
  it('maps TMDB codes to subtitle codes, preferring the regional variant the user already uses', () => {
    expect(subtitleCodeForIso('es')).toBe('es');
    expect(subtitleCodeForIso('pt')).toBe('pt-br');
    expect(subtitleCodeForIso('pt', ['pt-pt'])).toBe('pt-pt');
    expect(subtitleCodeForIso('zh')).toBe('zh-cn');
    expect(subtitleCodeForIso('zh', ['en', 'zh-tw'])).toBe('zh-tw');
    expect(subtitleCodeForIso('cn')).toBe('zh-cn');
    expect(subtitleCodeForIso('nb')).toBe('no');
    expect(subtitleCodeForIso('xx')).toBe('');
    expect(subtitleCodeForIso(null)).toBe('');
  });
});

describe('defaultTrackLanguages', () => {
  const me = { learning: 'es', native: 'en', learningMode: true };

  it('shows the audio language, translated into the language being learned', () => {
    expect(defaultTrackLanguages({ ...me, audio: 'en' })).toEqual({ main: 'en', translation: 'es' });
    expect(defaultTrackLanguages({ ...me, audio: 'ko' })).toEqual({ main: 'ko', translation: 'es' });
  });

  it('translates into the native language when the audio already is the learning language', () => {
    expect(defaultTrackLanguages({ ...me, audio: 'es' })).toEqual({ main: 'es', translation: 'en' });
  });

  it('falls back to the learning language when the audio is unknown or unsupported', () => {
    expect(defaultTrackLanguages({ ...me, audio: null })).toEqual({ main: 'es', translation: 'en' });
    expect(defaultTrackLanguages({ ...me, audio: 'xx' })).toEqual({ main: 'es', translation: 'en' });
  });

  it('has no translation when there is nothing different to translate into', () => {
    expect(defaultTrackLanguages({ ...me, native: '', audio: 'es' })).toEqual({ main: 'es', translation: '' });
  });

  it('uses one track in the native language when learning is off', () => {
    expect(defaultTrackLanguages({ ...me, learningMode: false, audio: 'ko' })).toEqual({ main: 'en', translation: '' });
    expect(defaultTrackLanguages({ ...me, native: '', learningMode: false, audio: 'ko' })).toEqual({
      main: 'ko',
      translation: '',
    });
  });
});
