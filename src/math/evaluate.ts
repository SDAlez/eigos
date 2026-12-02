import { Exact, ExactError } from './exact/exact';
import { exactToLatex } from './exact/format';
import { Rational } from './exact/rational';
import { isNumberNode, numberNodeToString, type MathJsonExpr } from './mathjson';

export class EvalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EvalError';
  }
}

export interface Evaluation {
  /** exact value, or null when it could not be kept exactly (see exactNote) */
  exact: Exact | null;
  exactLatex: string | null;
  /** why there is no exact value */
  exactNote?: string;
  approx: number;
  /** true when the exact value is a terminating decimal equal to `approx`'s display */
  exactIsDecimal: boolean;
}

/** Evaluates MathJSON to an exact value (when possible) and a float approximation. */
export function evaluate(expr: MathJsonExpr): Evaluation {
  try {
    const exact = evalExact(expr);
    const r = exact.asRational();
    return {
      exact,
      exactLatex: exactToLatex(exact),
      approx: exact.approx(),
      exactIsDecimal: r !== null && r.isTerminatingDecimal() && r.d < 10n ** 12n,
    };
  } catch (e) {
    if (e instanceof ExactError && e.kind === 'domain') throw new EvalError(e.message);
    if (!(e instanceof ExactError)) throw e;
    const approx = evalFloat(expr);
    return { exact: null, exactLatex: null, exactNote: e.message, approx, exactIsDecimal: false };
  }
}

function args(expr: MathJsonExpr): MathJsonExpr[] {
  return Array.isArray(expr) ? (expr.slice(1) as MathJsonExpr[]) : [];
}

function arity(expr: MathJsonExpr & unknown[], n: number) {
  if (expr.length - 1 !== n) throw new EvalError(`${expr[0]} expects ${n} argument${n === 1 ? '' : 's'}`);
}

export function evalExact(expr: MathJsonExpr): Exact {
  if (isNumberNode(expr)) return Exact.fromRational(Rational.parseDecimal(numberNodeToString(expr)));
  const [head] = expr;
  const xs = args(expr);
  switch (head) {
    case 'Add':
      return xs.reduce<Exact>((acc, x) => acc.add(evalExact(x)), Exact.ZERO);
    case 'Multiply':
      return xs.reduce<Exact>((acc, x) => acc.mul(evalExact(x)), Exact.ONE);
    case 'Negate':
      arity(expr, 1);
      return evalExact(xs[0]).neg();
    case 'Divide':
      arity(expr, 2);
      return evalExact(xs[0]).div(evalExact(xs[1]));
    case 'Power':
      arity(expr, 2);
      return evalExact(xs[0]).pow(evalExact(xs[1]));
    case 'Sqrt':
      arity(expr, 1);
      return evalExact(xs[0]).root(Exact.fromInteger(2));
    case 'Root':
      arity(expr, 2);
      return evalExact(xs[0]).root(evalExact(xs[1]));
    default:
      throw new EvalError(`Unknown operation ${String(head)}`);
  }
}

/** Plain floating-point evaluation with real-number semantics (odd roots of negatives are real). */
export function evalFloat(expr: MathJsonExpr): number {
  if (isNumberNode(expr)) return Number(numberNodeToString(expr));
  const [head] = expr;
  const xs = args(expr).map(evalFloat);
  switch (head) {
    case 'Add':
      return xs.reduce((a, b) => a + b, 0);
    case 'Multiply':
      return xs.reduce((a, b) => a * b, 1);
    case 'Negate':
      return -xs[0];
    case 'Divide':
      if (xs[1] === 0) throw new EvalError('Division by zero');
      return xs[0] / xs[1];
    case 'Power':
      return realPow(xs[0], xs[1]);
    case 'Sqrt':
      return realPow(xs[0], 0.5);
    case 'Root':
      if (xs[1] === 0) throw new EvalError('The 0th root is undefined');
      return realRoot(xs[0], xs[1]);
    default:
      throw new EvalError(`Unknown operation ${String(head)}`);
  }
}

function realRoot(x: number, n: number): number {
  if (x < 0 && Number.isInteger(n) && Math.abs(n) % 2 === 1) return -((-x) ** (1 / n));
  return realPow(x, 1 / n);
}

function realPow(b: number, e: number): number {
  if (b >= 0 || Number.isInteger(e)) {
    if (b === 0 && e < 0) throw new EvalError('Division by zero');
    return b ** e;
  }
  const frac = nearbyFraction(e);
  if (frac && frac[1] % 2 === 1) {
    const magnitude = (-b) ** e;
    return frac[0] % 2 === 0 ? magnitude : -magnitude;
  }
  throw new EvalError('Even root of a negative number is not a real number');
}

/** Small-denominator fraction p/q equal to x (within float noise), via continued fractions. */
function nearbyFraction(x: number): [number, number] | null {
  let [h0, h1, k0, k1] = [0, 1, 1, 0];
  let v = x;
  for (let i = 0; i < 32; i++) {
    const a = Math.floor(v);
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > 1000) return null;
    if (Math.abs(h1 / k1 - x) < 1e-12 * Math.max(1, Math.abs(x))) return [h1, k1];
    v = 1 / (v - a);
    if (!Number.isFinite(v)) break;
  }
  return Math.abs(h1 / k1 - x) < 1e-12 ? [h1, k1] : null;
}

// ───────────────────────────── display ─────────────────────────────

/** Desmos-like decimal display: up to 12 significant digits, scientific for extremes. */
export function formatApprox(x: number, digits = 12): string {
  if (Number.isNaN(x)) return 'undefined';
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '-\\infty';
  if (x === 0) return '0';
  const abs = Math.abs(x);
  if (abs >= 1e12 || abs < 1e-6) {
    const [mantissa, exponent] = x.toExponential(digits - 1).split('e');
    const m = trimZeros(mantissa);
    return `${m}\\times10^{${Number(exponent)}}`;
  }
  return trimZeros(x.toPrecision(digits));
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}
