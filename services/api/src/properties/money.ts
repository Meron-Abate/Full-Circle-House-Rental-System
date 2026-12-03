/**
 * Money handling. All amounts are stored as integer santim (1 ETB = 100 santim).
 * Input is a decimal string so binary floating-point never touches a price.
 */

const DECIMAL = /^\d{1,9}(\.\d{1,2})?$/;

/** "15000" → 1500000, "15000.5" → 1500050, "12.34" → 1234. Throws on anything else. */
export function parseEtbToMinor(value: string): number {
  if (!DECIMAL.test(value)) {
    throw new Error(`Invalid ETB amount "${value}". Use up to two decimals, e.g. 15000 or 15000.50`);
  }
  const [whole, frac = ''] = value.split('.');
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`ETB amount "${value}" is out of range`);
  }
  return minor;
}

/** 1500050 → "15000.50". */
export function formatMinorAsEtb(minor: number): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}
