/**
 * Integer factorisation used to simplify radicals (√12 → 2√3).
 *
 * Trial division up to TRIAL_LIMIT. If a cofactor larger than TRIAL_LIMIT² is
 * left over it is kept as a single "pseudo-prime" factor: simplification may
 * then miss a perfect power hidden in it, but results stay correct.
 */
const TRIAL_LIMIT = 1_000_000n;

const cache = new Map<bigint, Map<bigint, bigint>>();

export function factorize(n: bigint): Map<bigint, bigint> {
  if (n <= 0n) throw new RangeError('factorize expects a positive integer');
  const hit = cache.get(n);
  if (hit) return hit;

  const factors = new Map<bigint, bigint>();
  let m = n;
  const take = (p: bigint) => {
    let k = 0n;
    while (m % p === 0n) {
      m /= p;
      k++;
    }
    if (k > 0n) factors.set(p, k);
  };

  take(2n);
  take(3n);
  for (let p = 5n; p <= TRIAL_LIMIT && p * p <= m; p += 6n) {
    take(p);
    take(p + 2n);
  }
  if (m > 1n) factors.set(m, (factors.get(m) ?? 0n) + 1n);

  if (cache.size > 5000) cache.clear();
  cache.set(n, factors);
  return factors;
}
