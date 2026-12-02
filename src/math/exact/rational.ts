import { abs, gcd, ratioToNumber } from './bigint';

/** An exact fraction n/d with d > 0 and gcd(n, d) = 1. Immutable. */
export class Rational {
  readonly n: bigint;
  readonly d: bigint;

  static readonly ZERO = new Rational(0n, 1n);
  static readonly ONE = new Rational(1n, 1n);
  static readonly MINUS_ONE = new Rational(-1n, 1n);

  constructor(n: bigint, d: bigint = 1n) {
    if (d === 0n) throw new RangeError('Rational with zero denominator');
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d);
    this.n = g > 1n ? n / g : n;
    this.d = g > 1n ? d / g : d;
  }

  static from(value: bigint | number): Rational {
    return new Rational(BigInt(value), 1n);
  }

  /** Parses "12", "-0.125", ".5" exactly. */
  static parseDecimal(text: string): Rational {
    const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(text.trim());
    if (!m || (m[2] === '' && (m[3] ?? '') === '')) throw new SyntaxError(`Not a decimal: ${text}`);
    const [, sign, whole, frac = ''] = m;
    const digits = BigInt((whole || '0') + frac);
    const r = new Rational(digits, 10n ** BigInt(frac.length));
    return sign === '-' ? r.neg() : r;
  }

  get sign(): -1 | 0 | 1 {
    return this.n === 0n ? 0 : this.n < 0n ? -1 : 1;
  }

  isZero(): boolean {
    return this.n === 0n;
  }

  isOne(): boolean {
    return this.n === 1n && this.d === 1n;
  }

  isInteger(): boolean {
    return this.d === 1n;
  }

  add(o: Rational): Rational {
    if (this.d === o.d) return new Rational(this.n + o.n, this.d);
    return new Rational(this.n * o.d + o.n * this.d, this.d * o.d);
  }

  sub(o: Rational): Rational {
    return this.add(o.neg());
  }

  mul(o: Rational): Rational {
    return new Rational(this.n * o.n, this.d * o.d);
  }

  div(o: Rational): Rational {
    if (o.n === 0n) throw new RangeError('Division by zero');
    return new Rational(this.n * o.d, this.d * o.n);
  }

  neg(): Rational {
    return new Rational(-this.n, this.d);
  }

  abs(): Rational {
    return this.n < 0n ? this.neg() : this;
  }

  inv(): Rational {
    return new Rational(this.d, this.n);
  }

  /** Integer power (k may be negative). */
  pow(k: bigint): Rational {
    if (k === 0n) return Rational.ONE;
    if (k < 0n) return this.inv().pow(-k);
    return new Rational(this.n ** k, this.d ** k);
  }

  floor(): bigint {
    const q = this.n / this.d;
    return this.n < 0n && q * this.d !== this.n ? q - 1n : q;
  }

  equals(o: Rational): boolean {
    return this.n === o.n && this.d === o.d;
  }

  compare(o: Rational): number {
    const diff = this.n * o.d - o.n * this.d;
    return diff === 0n ? 0 : diff < 0n ? -1 : 1;
  }

  toNumber(): number {
    return ratioToNumber(this.n, this.d);
  }

  /** True when the denominator only has factors 2 and 5 (a terminating decimal). */
  isTerminatingDecimal(): boolean {
    let d = this.d;
    while (d % 2n === 0n) d /= 2n;
    while (d % 5n === 0n) d /= 5n;
    return d === 1n;
  }

  toString(): string {
    return this.d === 1n ? this.n.toString() : `${this.n}/${this.d}`;
  }

  toLatex(): string {
    if (this.d === 1n) return this.n.toString();
    const body = `\\frac{${abs(this.n)}}{${this.d}}`;
    return this.n < 0n ? '-' + body : body;
  }
}
