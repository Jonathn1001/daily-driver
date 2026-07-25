import { toBool, toList } from './env.util';

describe('toBool', () => {
  it.each(['true', 'TRUE', ' True ', '1', 'yes', 'on'])(
    'parses %s as true',
    (value) => {
      expect(toBool(value, false)).toBe(true);
    },
  );

  it.each(['false', 'FALSE', ' False ', '0', 'no', 'off', ''])(
    'parses %s as false',
    (value) => {
      expect(toBool(value, true)).toBe(false);
    },
  );

  it('passes real booleans through', () => {
    expect(toBool(true, false)).toBe(true);
    expect(toBool(false, true)).toBe(false);
  });

  it('falls back when the value is missing', () => {
    expect(toBool(undefined, false)).toBe(false);
    expect(toBool(undefined, true)).toBe(true);
    expect(toBool(null, false)).toBe(false);
  });

  it('falls back on an unrecognized value rather than guessing', () => {
    expect(toBool('maybe', false)).toBe(false);
    expect(toBool(42, false)).toBe(false);
  });
});

describe('toList', () => {
  it('splits on commas and trims', () => {
    expect(toList('http://a.test, http://b.test', [])).toEqual([
      'http://a.test',
      'http://b.test',
    ]);
  });

  it('drops empty segments', () => {
    expect(toList('a,,b, ,c', [])).toEqual(['a', 'b', 'c']);
  });

  it('falls back when missing or empty', () => {
    expect(toList(undefined, ['default'])).toEqual(['default']);
    expect(toList('', ['default'])).toEqual(['default']);
    expect(toList('  ,  ', ['default'])).toEqual(['default']);
  });

  it('falls back on a non-string value', () => {
    expect(toList(7, ['default'])).toEqual(['default']);
  });
});
