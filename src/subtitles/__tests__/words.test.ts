import { tokenizeLine } from '../words';

const words = (line: string, lang?: string) =>
  tokenizeLine(line, lang)
    .filter((t) => t.word)
    .map((t) => t.text);

describe('tokenizeLine', () => {
  it.each([
    ['¿Dónde estabas anoche?', ['Dónde', 'estabas', 'anoche']],
    ["C'est l'homme qu'il faut, n'est-ce pas ?", ["C'est", "l'homme", "qu'il", 'faut', "n'est-ce", 'pas']],
    ['Größe, Übermaß und Spaß.', ['Größe', 'Übermaß', 'und', 'Spaß']],
    ['Don’t—stop! 42 times…', ['Don’t', 'stop', '42', 'times']],
    ['Привет, как дела?', ['Привет', 'как', 'дела']],
    ['«Sí», dijo.', ['Sí', 'dijo']],
  ])('splits %s', (line, expected) => {
    expect(words(line)).toEqual(expected);
  });

  it('keeps every character so the line can be rebuilt', () => {
    const line = '  ¡Hola, señor García!  ¿Qué tal?';
    expect(
      tokenizeLine(line)
        .map((t) => t.text)
        .join(''),
    ).toBe(line);
  });

  it('splits languages without spaces into words', () => {
    const tokens = tokenizeLine('我们走吧。', 'zh');
    expect(tokens.map((t) => t.text).join('')).toBe('我们走吧。');
    expect(tokens.filter((t) => t.word).length).toBeGreaterThan(1);
    expect(tokens.find((t) => t.text === '。')?.word).toBe(false);
  });

  it('returns nothing for an empty line', () => {
    expect(tokenizeLine('')).toEqual([]);
  });
});
