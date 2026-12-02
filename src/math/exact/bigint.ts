export const abs = (a: bigint): bigint => (a < 0n ? -a : a);

export function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

export function bitLength(a: bigint): number {
  a = abs(a);
  return a === 0n ? 0 : a.toString(2).length;
}

/** n / d as a float, accurate even when n and d are far beyond 2^1024. */
export function ratioToNumber(n: bigint, d: bigint): number {
  if (n === 0n) return 0;
  const negative = n < 0n !== d < 0n;
  n = abs(n);
  d = abs(d);
  const shift = bitLength(n) - bitLength(d) - 64;
  const q = shift > 0 ? n / (d << BigInt(shift)) : (n << BigInt(-shift)) / d;
  // split the scaling so that 2**shift alone never under/overflows prematurely
  const half = Math.trunc(shift / 2);
  const value = Number(q) * 2 ** half * 2 ** (shift - half);
  return negative ? -value : value;
}
