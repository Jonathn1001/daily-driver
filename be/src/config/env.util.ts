/**
 * Environment values arrive from `@nestjs/config` as strings, so
 * `configService.get<boolean>('X')` is a cast, not a parser — the string
 * `'false'` is truthy. These helpers parse instead of casting.
 */

const TRUTHY = new Set(['true', '1', 'yes', 'on']);
const FALSY = new Set(['false', '0', 'no', 'off', '']);

/**
 * Parses an environment value as a boolean. Unrecognized values return the
 * fallback rather than throwing, so a typo resolves to the safe default.
 */
export function toBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value !== 'string') {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();
  if (TRUTHY.has(normalized)) {
    return true;
  }
  if (FALSY.has(normalized)) {
    return false;
  }
  return fallback;
}

/**
 * Parses a comma-separated environment value into a trimmed list.
 * An absent or entirely empty value returns the fallback.
 */
export function toList(value: unknown, fallback: string[]): string[] {
  if (typeof value !== 'string') {
    return fallback;
  }

  const items = value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return items.length > 0 ? items : fallback;
}
