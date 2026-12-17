import { hexToHsv, hsvToHex, normalizeHex } from '../color';

describe('color utils', () => {
  it('normalizes hex input', () => {
    expect(normalizeHex('fff')).toBe('#FFFFFF');
    expect(normalizeHex('#12ab9f')).toBe('#12AB9F');
    expect(normalizeHex('#12ab9')).toBeNull();
    expect(normalizeHex('zzzzzz')).toBeNull();
  });

  it('converts HSV to hex', () => {
    expect(hsvToHex({ h: 0, s: 1, v: 1 })).toBe('#FF0000');
    expect(hsvToHex({ h: 120, s: 1, v: 1 })).toBe('#00FF00');
    expect(hsvToHex({ h: 240, s: 1, v: 0.5 })).toBe('#000080');
    expect(hsvToHex({ h: 0, s: 0, v: 1 })).toBe('#FFFFFF');
    expect(hsvToHex({ h: 0, s: 0, v: 0 })).toBe('#000000');
  });

  it('round-trips hex → HSV → hex', () => {
    for (const hex of ['#F5A524', '#9CCBFF', '#12AB9F', '#808080', '#FFFFFF', '#000000']) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
  });
});
