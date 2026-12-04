import { describe, expect, it } from 'vitest';
import { parseLatex } from '../latex/parser';
import { ParseError } from '../latex/tokeniser';

const p = (s: string) => parseLatex(s);

describe('parseLatex', () => {
  it('parses numbers', () => {
    expect(p('42')).toEqual(42);
    expect(p('0.5')).toEqual(0.5);
    expect(p('.25')).toEqual(0.25);
    expect(p('12345678901234567890')).toEqual({ num: '12345678901234567890' });
    expect(p('0.1000000000000000000001')).toEqual({ num: '0.1000000000000000000001' });
  });

  it('parses addition, subtraction and negation', () => {
    expect(p('1+2+3')).toEqual(['Add', 1, 2, 3]);
    expect(p('1-2')).toEqual(['Add', 1, -2]);
    expect(p('-3')).toEqual(-3);
    expect(p('1+-2')).toEqual(['Add', 1, -2]);
    expect(p('-\\sqrt{2}')).toEqual(['Negate', ['Sqrt', 2]]);
  });

  it('parses products and quotients left to right', () => {
    expect(p('2\\cdot3\\times4*5')).toEqual(['Multiply', 2, 3, 4, 5]);
    expect(p('8/4/2')).toEqual(['Divide', ['Divide', 8, 4], 2]);
    expect(p('6\\div2\\cdot3')).toEqual(['Multiply', ['Divide', 6, 2], 3]);
  });

  it('parses implicit multiplication', () => {
    expect(p('2\\sqrt{3}')).toEqual(['Multiply', 2, ['Sqrt', 3]]);
    expect(p('(1+2)(3)')).toEqual(['Multiply', ['Add', 1, 2], 3]);
    expect(p('2\\left(3\\right)')).toEqual(['Multiply', 2, 3]);
    expect(p('\\frac{1}{2}\\frac{3}{4}')).toEqual(['Multiply', ['Divide', 1, 2], ['Divide', 3, 4]]);
  });

  it('parses powers with correct precedence', () => {
    expect(p('2^{10}')).toEqual(['Power', 2, 10]);
    expect(p('2^3')).toEqual(['Power', 2, 3]);
    expect(p('2^23')).toEqual(['Multiply', ['Power', 2, 2], 3]); // LaTeX: only one digit is the exponent
    expect(p('-2^2')).toEqual(['Negate', ['Power', 2, 2]]);
    expect(p('2^3^2')).toEqual(['Power', 2, ['Power', 3, 2]]);
    expect(p('2^{-1}')).toEqual(['Power', 2, -1]);
    expect(p('2^-1')).toEqual(['Power', 2, -1]);
    expect(p('4^(1/2)')).toEqual(['Power', 4, ['Divide', 1, 2]]);
    expect(p('2\\cdot3^2')).toEqual(['Multiply', 2, ['Power', 3, 2]]);
  });

  it('parses fractions and roots', () => {
    expect(p('\\frac{1}{2}')).toEqual(['Divide', 1, 2]);
    expect(p('\\frac12')).toEqual(['Divide', 1, 2]);
    expect(p('\\dfrac{1+2}{3}')).toEqual(['Divide', ['Add', 1, 2], 3]);
    expect(p('\\sqrt{2}')).toEqual(['Sqrt', 2]);
    expect(p('\\sqrt2')).toEqual(['Sqrt', 2]);
    expect(p('\\sqrt[3]{8}')).toEqual(['Root', 8, 3]);
    expect(p('\\frac{\\sqrt{2}}{2}')).toEqual(['Divide', ['Sqrt', 2], 2]);
  });

  it('accepts MathLive-style output', () => {
    expect(p('\\left(1+2\\right)^{2}')).toEqual(['Power', ['Add', 1, 2], 2]);
    expect(p('1\\,+\\;2')).toEqual(['Add', 1, 2]);
    expect(p('{1+2}\\cdot3')).toEqual(['Multiply', ['Add', 1, 2], 3]);
  });

  it('reports errors', () => {
    const bad = ['', '1+', '(1+2', '1+2)', '\\frac{1}', '\\sqrt{}', '2 3', '\\foo', '1..2', '2^', '\\placeholder{}', '*3'];
    for (const s of bad) expect(() => p(s), s).toThrow(ParseError);
  });

  // Regression: "2 3" was rejected, but a sign in front of the first number hid it,
  // so "-2 3" was silently read as -2·3 = -6. The parser now looks past any run of
  // +/− signs to see whether the operand starts with a number literal.
  it('rejects two numbers in a row even after leading signs', () => {
    const bad = [
      '-2 3', // sign at the start of the row
      '--2 3', // several signs
      '+-2 3', // mixed signs
      '1+-2 3', // signed term after +
      '2\\cdot -3 4', // signed operand after an explicit ×
      '2\\div -3 4', // signed operand after ÷
    ];
    for (const s of bad) expect(() => p(s), s).toThrow('Two numbers in a row');
  });

  // The fix must not reject valid input: a signed number followed by something
  // other than a bare number is still implicit multiplication.
  it('still allows implicit multiplication after a signed number', () => {
    expect(p('-2\\sqrt{3}')).toEqual(['Multiply', -2, ['Sqrt', 3]]);
    expect(p('-2(3)')).toEqual(['Multiply', -2, 3]);
    expect(p('2\\cdot -3\\sqrt{2}')).toEqual(['Multiply', 2, -3, ['Sqrt', 2]]);
  });
});
