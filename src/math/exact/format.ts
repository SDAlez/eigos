import type { Exact, Factor, Term } from './exact';
import { Rational } from './rational';

/** LaTeX for an exact value, e.g. \frac{\sqrt{2}}{2} or 3+2\sqrt{2}. */
export function exactToLatex(x: Exact): string {
  if (x.isZero()) return '0';
  // constants first, then radicals (terms are already sorted that way) — but lead
  // with a positive term when there is one: √3−1 rather than −1+√3
  const terms = [...x.terms];
  const firstPositive = terms.findIndex((t) => t.coef.sign > 0);
  if (firstPositive > 0) terms.unshift(...terms.splice(firstPositive, 1));
  return terms
    .map((t, i) => {
      const body = termToLatex(t);
      const negative = t.coef.sign < 0;
      if (i === 0) return negative ? '-' + body : body;
      return (negative ? '-' : '+') + body;
    })
    .join('');
}

/** |term| as LaTeX (the sign is handled by the caller). */
function termToLatex(t: Term): string {
  const c = t.coef.abs();
  const numFactors: string[] = [];
  const denFactors: string[] = [];

  // primes grouped by root index: 2^(1/3)·3^(2/3) → ∛18
  const radicands = new Map<bigint, bigint>();
  for (const f of t.factors) {
    if (f.base.kind !== 'prime') continue;
    const index = f.exp.d;
    radicands.set(index, (radicands.get(index) ?? 1n) * f.base.p ** f.exp.n);
  }
  for (const index of [...radicands.keys()].sort((a, b) => (a < b ? -1 : 1))) {
    numFactors.push(rootLatex(radicands.get(index)!.toString(), index));
  }

  for (const f of t.factors) {
    if (f.base.kind !== 'atom') continue;
    if (f.exp.sign > 0) numFactors.push(atomPower(f, f.exp, numFactors.length > 0));
    else denFactors.push(atomPower(f, f.exp.neg(), denFactors.length > 0 || c.d !== 1n));
  }

  const numCoef = c.n === 1n && numFactors.length > 0 ? '' : c.n.toString();
  const numerator = numCoef + numFactors.join('');
  if (c.d === 1n && denFactors.length === 0) return numerator;

  const denCoef = c.d === 1n && denFactors.length > 0 ? '' : c.d.toString();
  return `\\frac{${numerator}}{${denCoef + denFactors.join('')}}`;
}

function rootLatex(radicand: string, index: bigint): string {
  return index === 2n ? `\\sqrt{${radicand}}` : `\\sqrt[${index}]{${radicand}}`;
}

/** (atom)^e for e > 0, written as a root when possible. */
function atomPower(f: Factor, e: Rational, needsParensIfPlain: boolean): string {
  if (f.base.kind !== 'atom') throw new Error('unreachable');
  const inner = exactToLatex(f.base.value);
  if (e.isOne()) return needsParensIfPlain ? `\\left(${inner}\\right)` : inner;
  if (e.n === 1n) return rootLatex(inner, e.d);
  if (e.isInteger()) return `\\left(${inner}\\right)^{${e.n}}`;
  return `\\left(${inner}\\right)^{\\frac{${e.n}}{${e.d}}}`;
}
