import { describe, expect, it } from 'vitest';
import { calculate } from '..';

function exact(latex: string): string | null {
  const r = calculate(latex);
  if (r.status !== 'ok') throw new Error(`${latex}: ${r.status === 'error' ? r.message : 'empty'}`);
  return r.evaluation.exactLatex;
}

function approx(latex: string): number {
  const r = calculate(latex);
  if (r.status !== 'ok') throw new Error(`${latex}: ${r.status === 'error' ? r.message : 'empty'}`);
  return r.evaluation.approx;
}

function error(latex: string): string {
  const r = calculate(latex);
  if (r.status !== 'error') throw new Error(`${latex} should fail`);
  return r.message;
}

describe('rational arithmetic', () => {
  it('is exact', () => {
    expect(exact('1+2\\cdot3')).toBe('7');
    expect(exact('0.1+0.2')).toBe('\\frac{3}{10}');
    expect(exact('\\frac{1}{3}+\\frac{1}{6}')).toBe('\\frac{1}{2}');
    expect(exact('-\\frac{2}{4}')).toBe('-\\frac{1}{2}');
    expect(exact('2^{10}')).toBe('1024');
    expect(exact('2^{-3}')).toBe('\\frac{1}{8}');
    expect(exact('\\left(\\frac{2}{3}\\right)^{-2}')).toBe('\\frac{9}{4}');
    expect(exact('2^{100}')).toBe('1267650600228229401496703205376');
    expect(exact('0^0')).toBe('1');
    expect(exact('-2^2')).toBe('-4');
    expect(exact('(-2)^2')).toBe('4');
  });

  it('gives approximations', () => {
    expect(approx('\\frac{1}{3}')).toBeCloseTo(0.3333333333, 10);
    expect(approx('0.1+0.2')).toBe(0.3);
  });
});

describe('radicals', () => {
  it('simplifies roots of rationals', () => {
    expect(exact('\\sqrt{4}')).toBe('2');
    expect(exact('\\sqrt{8}')).toBe('2\\sqrt{2}');
    expect(exact('\\sqrt{12}')).toBe('2\\sqrt{3}');
    expect(exact('\\sqrt{\\frac{1}{2}}')).toBe('\\frac{\\sqrt{2}}{2}');
    expect(exact('\\frac{1}{\\sqrt{2}}')).toBe('\\frac{\\sqrt{2}}{2}');
    expect(exact('\\sqrt[3]{54}')).toBe('3\\sqrt[3]{2}');
    expect(exact('\\sqrt[3]{-8}')).toBe('-2');
    expect(exact('\\sqrt[3]{-54}')).toBe('-3\\sqrt[3]{2}');
    expect(exact('8^{\\frac{2}{3}}')).toBe('4');
    expect(exact('2^{\\frac{3}{2}}')).toBe('2\\sqrt{2}');
    expect(exact('\\sqrt{0.25}')).toBe('\\frac{1}{2}');
    expect(exact('\\sqrt[4]{4}')).toBe('\\sqrt{2}');
  });

  it('combines like radicals', () => {
    expect(exact('\\sqrt{8}+\\sqrt{18}')).toBe('5\\sqrt{2}');
    expect(exact('\\sqrt{2}\\cdot\\sqrt{3}')).toBe('\\sqrt{6}');
    expect(exact('\\sqrt{2}\\sqrt{2}')).toBe('2');
    expect(exact('\\sqrt{2}-\\sqrt{2}')).toBe('0');
    expect(exact('\\sqrt[3]{2}\\sqrt[3]{4}')).toBe('2');
    expect(exact('\\sqrt{2}\\sqrt[3]{2}')).toBe('\\sqrt[6]{32}');
    expect(exact('\\sqrt{2}\\sqrt[3]{3}')).toBe('\\sqrt{2}\\sqrt[3]{3}');
  });

  it('expands powers of sums', () => {
    expect(exact('(1+\\sqrt{2})^2')).toBe('3+2\\sqrt{2}');
    expect(exact('(1+\\sqrt{2})(1-\\sqrt{2})')).toBe('-1');
    expect(exact('(\\sqrt{2}+\\sqrt{3})^2')).toBe('5+2\\sqrt{6}');
  });

  it('rationalizes square-root denominators', () => {
    expect(exact('\\frac{2}{1+\\sqrt{3}}')).toBe('\\sqrt{3}-1');
    expect(exact('\\frac{1}{\\sqrt{2}+\\sqrt{3}}')).toBe('\\sqrt{3}-\\sqrt{2}');
    expect(exact('\\frac{1}{1+\\sqrt{2}+\\sqrt{3}}')).toBe('\\frac{1}{2}+\\frac{\\sqrt{2}}{4}-\\frac{\\sqrt{6}}{4}');
    expect(approx('\\frac{1}{1+\\sqrt{2}+\\sqrt{3}}')).toBeCloseTo(1 / (1 + Math.SQRT2 + Math.sqrt(3)), 12);
  });

  it('keeps nested radicals exact', () => {
    expect(exact('\\sqrt{1+\\sqrt{2}}')).toBe('\\sqrt{1+\\sqrt{2}}');
    expect(exact('\\sqrt{1+\\sqrt{2}}^2')).toBe('1+\\sqrt{2}');
    expect(exact('\\sqrt{2+2\\sqrt{2}}')).toBe('\\sqrt{2}\\sqrt{1+\\sqrt{2}}');
    expect(exact('\\sqrt{1+\\sqrt{2}}-\\sqrt{1+\\sqrt{2}}')).toBe('0');
    expect(exact('\\frac{1}{1+\\sqrt[3]{2}}')).toBe('\\frac{1}{1+\\sqrt[3]{2}}');
    expect(approx('\\sqrt{1+\\sqrt{2}}')).toBeCloseTo(Math.sqrt(1 + Math.SQRT2), 12);
    expect(exact('\\sqrt[3]{1-\\sqrt{5}}')).toBe('-\\sqrt[3]{\\sqrt{5}-1}');
  });

  it('falls back to an approximation when no exact form exists', () => {
    const r = calculate('2^{\\sqrt{2}}');
    expect(r.status).toBe('ok');
    if (r.status === 'ok') {
      expect(r.evaluation.exact).toBeNull();
      expect(r.evaluation.approx).toBeCloseTo(2 ** Math.SQRT2, 12);
    }
    const big = calculate('10^{100000}');
    expect(big.status).toBe('ok');
    if (big.status === 'ok') expect(big.evaluation.exact).toBeNull();
  });
});

describe('errors', () => {
  it('reports domain errors', () => {
    expect(error('\\frac{1}{0}')).toMatch(/zero/);
    expect(error('\\frac{1}{\\sqrt{2}-\\sqrt{2}}')).toMatch(/zero/);
    expect(error('\\sqrt{-1}')).toMatch(/not a real/);
    expect(error('(-8)^{\\frac{1}{2}}')).toMatch(/not a real/);
    expect(error('0^{-1}')).toMatch(/zero/);
  });
});
