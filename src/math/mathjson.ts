/**
 * A small subset of MathJSON (https://mathlive.io/math-json/) used by Eigos.
 *
 *   number            → 42, 0.5                 (exactly representable decimals)
 *   { num: "..." }    → "0.1000000000000000001" (anything a JS number would round)
 *   ["Add", a, b, …]
 *   ["Negate", a]
 *   ["Multiply", a, b, …]
 *   ["Divide", a, b]
 *   ["Power", base, exponent]
 *   ["Sqrt", a]
 *   ["Root", a, index]
 */
export type MathJsonNumber = number | { num: string };
export type MathJsonFunction = [MathJsonHead, ...MathJsonExpr[]];
export type MathJsonExpr = MathJsonNumber | MathJsonFunction;

export type MathJsonHead =
  | 'Add'
  | 'Negate'
  | 'Multiply'
  | 'Divide'
  | 'Power'
  | 'Sqrt'
  | 'Root';

export function isNumberNode(e: MathJsonExpr): e is MathJsonNumber {
  return typeof e === 'number' || (!Array.isArray(e) && typeof e === 'object');
}

export function numberNodeToString(e: MathJsonNumber): string {
  return typeof e === 'number' ? String(e) : e.num;
}

/** Builds a number node from a decimal string, keeping it exact. */
export function makeNumber(text: string): MathJsonNumber {
  const n = Number(text);
  const normalized = normalizeDecimal(text);
  return String(n) === normalized ? n : { num: normalized };
}

function normalizeDecimal(text: string): string {
  let s = text;
  let sign = '';
  if (s.startsWith('-')) {
    sign = '-';
    s = s.slice(1);
  }
  if (s.startsWith('.')) s = '0' + s;
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  s = s.replace(/^0+(?=\d)/, '');
  if (s === '0') sign = '';
  return sign + s;
}

/** Pretty JSON where short arrays stay on one line. */
export function formatMathJson(e: MathJsonExpr, indent = 0): string {
  const flat = JSON.stringify(e);
  if (flat.length + indent <= 60 || !Array.isArray(e)) return flat;
  const pad = '  '.repeat(indent + 1);
  const [head, ...args] = e;
  const inner = args.map((a) => pad + formatMathJson(a, indent + 1)).join(',\n');
  return `[${JSON.stringify(head)},\n${inner}\n${'  '.repeat(indent)}]`;
}
