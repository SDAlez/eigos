import { bitLength } from './bigint';
import { factorize } from './primes';
import { Rational } from './rational';

/**
 * Exact real numbers built from rationals with + − × ÷, integer powers and roots.
 *
 * Representation: a finite sum of terms, each term being
 *
 *     coefficient · b₁^e₁ · b₂^e₂ · …
 *
 * where the coefficient is a Rational and every base bᵢ is positive:
 *   • a prime p with exponent eᵢ ∈ (0, 1)            e.g. 2^(1/2) = √2, 3^(2/3) = ∛9
 *   • an "atom": a sum that cannot be simplified further, raised to a rational
 *     power, e.g. (1+√2)^(1/2) or (1+∛2)^(-1). Atoms are stored positive and
 *     primitive (no common rational/radical content), so equal atoms get equal keys.
 *
 * Anything that reduces (√8 → 2√2, 1/√2 → √2/2, 2/(1+√3) → √3−1) is reduced;
 * everything else stays exact as an atom. This is *not* a CAS: no variables, and
 * identities like √(3+2√2) = 1+√2 (denesting) are not detected.
 */

export type ExactErrorKind = 'domain' | 'limit' | 'unsupported';

export class ExactError extends Error {
  constructor(
    message: string,
    public readonly kind: ExactErrorKind,
  ) {
    super(message);
    this.name = 'ExactError';
  }
}

const MAX_TERMS = 256;
const MAX_BITS = 50_000;
const MAX_POWER = 10_000n;

export type Base =
  | { readonly kind: 'prime'; readonly p: bigint; readonly key: string }
  | { readonly kind: 'atom'; readonly value: Exact; readonly key: string };

export interface Factor {
  readonly base: Base;
  readonly exp: Rational;
}

export interface Term {
  readonly coef: Rational;
  /** sorted with compareBases; never contains a zero exponent */
  readonly factors: readonly Factor[];
  /** canonical key of the radical part ("" for a plain rational) */
  readonly key: string;
}

const primeBases = new Map<bigint, Base>();
function primeBase(p: bigint): Base {
  let b = primeBases.get(p);
  if (!b) {
    b = { kind: 'prime', p, key: p.toString() };
    if (primeBases.size > 10_000) primeBases.clear();
    primeBases.set(p, b);
  }
  return b;
}

function compareBases(a: Base, b: Base): number {
  if (a.kind === 'prime' && b.kind === 'prime') return a.p < b.p ? -1 : a.p > b.p ? 1 : 0;
  if (a.kind !== b.kind) return a.kind === 'prime' ? -1 : 1;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

function factorsKey(factors: readonly Factor[]): string {
  return factors.map((f) => `${f.base.kind === 'atom' ? '[' + f.base.key + ']' : f.base.key}^${f.exp}`).join('*');
}

function compareTerms(a: Term, b: Term): number {
  if (a.factors.length !== b.factors.length) return a.factors.length - b.factors.length;
  for (let i = 0; i < a.factors.length; i++) {
    const c = compareBases(a.factors[i].base, b.factors[i].base) || a.factors[i].exp.compare(b.factors[i].exp);
    if (c !== 0) return c;
  }
  return 0;
}

function checkBits(r: Rational): Rational {
  if (bitLength(r.n) > MAX_BITS || bitLength(r.d) > MAX_BITS) {
    throw new ExactError('Number too large to keep exactly', 'limit');
  }
  return r;
}

export class Exact {
  /** sorted, unique keys, non-zero coefficients */
  readonly terms: readonly Term[];
  private _key?: string;
  private _approx?: number;

  private constructor(terms: readonly Term[]) {
    this.terms = terms;
  }

  static readonly ZERO = new Exact([]);
  static readonly ONE = Exact.fromRational(Rational.ONE);

  static fromRational(r: Rational): Exact {
    return r.isZero() ? Exact.ZERO : new Exact([{ coef: r, factors: [], key: '' }]);
  }

  static fromInteger(n: bigint | number): Exact {
    return Exact.fromRational(Rational.from(n));
  }

  /** Combines like terms and sorts. */
  private static fromTerms(terms: Iterable<Term>): Exact {
    const byKey = new Map<string, Term>();
    for (const t of terms) {
      const prev = byKey.get(t.key);
      byKey.set(t.key, prev ? { ...t, coef: prev.coef.add(t.coef) } : t);
    }
    const out = [...byKey.values()].filter((t) => !t.coef.isZero());
    if (out.length > MAX_TERMS) throw new ExactError('Expression has too many terms to keep exactly', 'limit');
    out.sort(compareTerms);
    return new Exact(out);
  }

  // ───────────────────────────── queries ─────────────────────────────

  isZero(): boolean {
    return this.terms.length === 0;
  }

  isRational(): boolean {
    return this.terms.length === 0 || (this.terms.length === 1 && this.terms[0].factors.length === 0);
  }

  /** The rational value, or null if the number is irrational. */
  asRational(): Rational | null {
    if (this.terms.length === 0) return Rational.ZERO;
    if (this.isRational()) return this.terms[0].coef;
    return null;
  }

  /** Canonical string: equal values (in this representation) have equal keys. */
  get key(): string {
    if (this._key === undefined) {
      this._key = this.terms.length === 0 ? '0' : this.terms.map((t) => `${t.coef}${t.key ? '*' + t.key : ''}`).join('+');
    }
    return this._key;
  }

  equals(o: Exact): boolean {
    return this.key === o.key;
  }

  /** Floating-point value. Every base is positive, so this never produces NaN. */
  approx(): number {
    if (this._approx === undefined) {
      let sum = 0;
      for (const t of this.terms) {
        let v = t.coef.toNumber();
        for (const f of t.factors) {
          const b = f.base.kind === 'prime' ? Number(f.base.p) : f.base.value.approx();
          v *= b ** f.exp.toNumber();
        }
        sum += v;
      }
      this._approx = sum;
    }
    return this._approx;
  }

  // ───────────────────────────── arithmetic ─────────────────────────────

  neg(): Exact {
    return new Exact(this.terms.map((t) => ({ ...t, coef: t.coef.neg() })));
  }

  add(o: Exact): Exact {
    if (this.isZero()) return o;
    if (o.isZero()) return this;
    return Exact.fromTerms([...this.terms, ...o.terms]);
  }

  sub(o: Exact): Exact {
    return this.add(o.neg());
  }

  mul(o: Exact): Exact {
    if (this.isZero() || o.isZero()) return Exact.ZERO;
    if (this.terms.length * o.terms.length > MAX_TERMS * 4) {
      throw new ExactError('Expression has too many terms to keep exactly', 'limit');
    }
    const parts: Term[] = [];
    for (const a of this.terms) {
      for (const b of o.terms) parts.push(...multiplyTerms(a, b).terms);
    }
    return Exact.fromTerms(parts);
  }

  div(o: Exact): Exact {
    return this.mul(o.inv());
  }

  inv(): Exact {
    if (this.isZero()) throw new ExactError('Division by zero', 'domain');
    if (this.terms.length === 1) return powTerm(this.terms[0], Rational.MINUS_ONE);
    let rationalized: Exact | null = null;
    try {
      rationalized = rationalize(this);
    } catch (e) {
      if (!(e instanceof ExactError && e.kind === 'limit')) throw e;
    }
    return rationalized ?? powSum(this, Rational.MINUS_ONE);
  }

  /** this^exponent for an exact exponent. Only rational exponents have exact results. */
  pow(exponent: Exact): Exact {
    const q = exponent.asRational();
    if (q === null) throw new ExactError('No exact form for an irrational exponent', 'unsupported');
    return this.powRational(q);
  }

  powRational(q: Rational): Exact {
    if (q.isZero()) return Exact.ONE; // 0^0 = 1, as in most calculators
    if (this.isZero()) {
      if (q.sign < 0) throw new ExactError('Division by zero', 'domain');
      return Exact.ZERO;
    }
    if (this.terms.length === 1) return powTerm(this.terms[0], q);
    if (q.isInteger()) return powSumInteger(this, q.n);
    return powSum(this, q);
  }

  /** n-th root (n a non-zero rational, usually a positive integer). */
  root(n: Exact): Exact {
    const q = n.asRational();
    if (q === null) throw new ExactError('No exact form for an irrational root index', 'unsupported');
    if (q.isZero()) throw new ExactError('The 0th root is undefined', 'domain');
    return this.powRational(q.inv());
  }

  /** Debug-friendly structure for the inspector. */
  toJSON(): unknown {
    return this.terms.map((t) => ({
      coef: t.coef.toString(),
      ...(t.factors.length
        ? {
            factors: t.factors.map((f) => ({
              base: f.base.kind === 'prime' ? f.base.p.toString() : { atom: f.base.value.toJSON() },
              exp: f.exp.toString(),
            })),
          }
        : {}),
    }));
  }

  /** Builds `coef · ∏ base^exp`, pulling whole powers out of radicals. */
  static term(coef: Rational, factors: Iterable<Factor>): Exact {
    const merged = new Map<string, Factor>();
    for (const f of factors) {
      const prev = merged.get(f.base.key);
      merged.set(f.base.key, prev ? { base: f.base, exp: prev.exp.add(f.exp) } : f);
    }

    let c = coef;
    const kept: Factor[] = [];
    const substitutions: Exact[] = [];

    for (const { base, exp } of merged.values()) {
      if (exp.isZero()) continue;
      const whole = exp.floor();
      if (base.kind === 'prime') {
        if (whole !== 0n) {
          if (bitLength(base.p) * Math.abs(Number(whole)) > MAX_BITS) {
            throw new ExactError('Number too large to keep exactly', 'limit');
          }
          c = checkBits(c.mul(new Rational(base.p).pow(whole)));
        }
        const frac = exp.sub(new Rational(whole));
        if (!frac.isZero()) kept.push({ base, exp: frac });
      } else if (whole >= 1n) {
        // (1+√2)^(3/2) → (1+√2) · (1+√2)^(1/2)
        substitutions.push(powSumInteger(base.value, whole));
        const frac = exp.sub(new Rational(whole));
        if (!frac.isZero()) kept.push({ base, exp: frac });
      } else {
        kept.push({ base, exp });
      }
    }

    if (c.isZero()) return Exact.ZERO;
    kept.sort((a, b) => compareBases(a.base, b.base));
    let result = new Exact([{ coef: c, factors: kept, key: factorsKey(kept) }]);
    for (const s of substitutions) result = result.mul(s);
    return result;
  }
}

function multiplyTerms(a: Term, b: Term): Exact {
  return Exact.term(a.coef.mul(b.coef), [...a.factors, ...b.factors]);
}

/** (c · ∏ bᵢ^eᵢ)^q — all bases positive, so only the sign of c needs care. */
function powTerm(t: Term, q: Rational): Exact {
  let sign = Rational.ONE;
  if (t.coef.sign < 0) {
    if (q.d % 2n === 0n) {
      throw new ExactError('Even root of a negative number is not a real number', 'domain');
    }
    if (q.n % 2n !== 0n) sign = Rational.MINUS_ONE; // odd numerator keeps the sign: (-8)^(1/3) = -2
  }
  const c = t.coef.abs();
  const factors: Factor[] = t.factors.map((f) => ({ base: f.base, exp: f.exp.mul(q) }));

  if (q.isInteger()) {
    if (q.n > MAX_POWER || q.n < -MAX_POWER || (bitLength(c.n) + bitLength(c.d)) * Math.abs(Number(q.n)) > MAX_BITS * 2) {
      throw new ExactError('Number too large to keep exactly', 'limit');
    }
    return Exact.term(checkBits(sign.mul(c.pow(q.n))), factors);
  }

  // split |c|^q into prime powers so that e.g. 12^(1/2) = 2·3^(1/2)
  for (const [p, k] of factorize(c.n === 0n ? 1n : c.n)) {
    factors.push({ base: primeBaseOf(p), exp: new Rational(k).mul(q) });
  }
  if (c.d !== 1n) {
    for (const [p, k] of factorize(c.d)) {
      factors.push({ base: primeBaseOf(p), exp: new Rational(-k).mul(q) });
    }
  }
  return Exact.term(sign, factors);
}

const primeBaseOf = primeBase;

function powSumInteger(s: Exact, k: bigint): Exact {
  if (k === 0n) return Exact.ONE;
  if (k < 0n) return powSumInteger(s.inv(), -k);
  if (k > MAX_POWER) throw new ExactError('Exponent too large to keep exactly', 'limit');
  let result = Exact.ONE;
  let base = s;
  let e = k;
  while (e > 0n) {
    if (e & 1n) result = result.mul(base);
    e >>= 1n;
    if (e > 0n) base = base.mul(base);
  }
  return result;
}

/**
 * s^q for a sum s with more than one term that cannot be simplified:
 *     s = sign · content · P   with P positive and primitive
 *     s^q = sign^q · content^q · [P]^q
 */
function powSum(s: Exact, q: Rational): Exact {
  const approx = s.approx();
  if (approx === 0 || !Number.isFinite(approx)) {
    throw new ExactError('Cannot decide the sign of this expression', 'limit');
  }
  const negative = approx < 0;
  if (negative && q.d % 2n === 0n) {
    throw new ExactError('Even root of a negative number is not a real number', 'domain');
  }

  const content = contentOf(s); // positive single term
  const contentInv = powTerm(content, Rational.MINUS_ONE);
  let primitive = s.mul(contentInv);
  if (negative) primitive = primitive.neg();

  const atom: Base = { kind: 'atom', value: primitive, key: primitive.key };
  const sign = negative && q.n % 2n !== 0n ? Rational.MINUS_ONE : Rational.ONE;
  return Exact.term(sign, [{ base: atom, exp: q }]).mul(powTerm(content, q));
}

/** Largest positive term dividing every term: gcd of coefficients times shared radical factors. */
function contentOf(s: Exact): Term {
  let num = 0n;
  let den = 1n;
  for (const t of s.terms) {
    num = gcdBig(num, t.coef.n);
    den = lcmBig(den, t.coef.d);
  }
  const coef = new Rational(num < 0n ? -num : num, den);

  let shared: Factor[] | null = null;
  for (const t of s.terms) {
    if (shared === null) {
      shared = t.factors.filter((f) => f.exp.sign > 0);
      continue;
    }
    shared = shared
      .map((f) => {
        const other = t.factors.find((g) => g.base.key === f.base.key);
        if (!other || other.exp.sign <= 0) return null;
        return { base: f.base, exp: f.exp.compare(other.exp) <= 0 ? f.exp : other.exp };
      })
      .filter((f): f is Factor => f !== null);
  }
  const factors = shared ?? [];
  return { coef, factors, key: factorsKey(factors) };
}

function gcdBig(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

function lcmBig(a: bigint, b: bigint): bigint {
  return (a / gcdBig(a, b)) * b;
}

/**
 * 1/D for a sum of square-root terms, by repeatedly multiplying with conjugates:
 *     D = A + B√p   →   D(A − B√p) = A² − B²p   (√p eliminated)
 * Returns null when D contains other kinds of radicals.
 */
function rationalize(d: Exact): Exact | null {
  for (const t of d.terms) {
    for (const f of t.factors) {
      if (f.base.kind !== 'prime' || f.exp.n !== 1n || f.exp.d !== 2n) return null;
    }
  }
  let num = Exact.ONE;
  let den = d;
  while (den.terms.length > 1) {
    const p = den.terms.find((t) => t.factors.length > 0)!.factors[0].base;
    const conjugate: Term[] = den.terms.map((t) =>
      t.factors.some((f) => f.base.key === p.key) ? { ...t, coef: t.coef.neg() } : t,
    );
    const conj = Exact.ZERO.add(fromTermList(conjugate));
    num = num.mul(conj);
    den = den.mul(conj);
  }
  return num.mul(powTerm(den.terms[0], Rational.MINUS_ONE));
}

function fromTermList(terms: Term[]): Exact {
  return terms.reduce((acc, t) => acc.add(Exact.term(t.coef, t.factors)), Exact.ZERO);
}
