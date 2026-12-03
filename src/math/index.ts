import { evaluate, EvalError, formatApprox, type Evaluation } from './evaluate';
import { parseLatex } from './latex/parser';
import { ParseError, tokenise, type Token } from './latex/tokeniser';
import type { MathJsonExpr } from './mathjson';

export { evaluate, evalExact, evalFloat, formatApprox, EvalError } from './evaluate';
export { parseLatex } from './latex/parser';
export { tokenise, ParseError } from './latex/tokeniser';
export { Exact, ExactError } from './exact/exact';
export { Rational } from './exact/rational';
export { exactToLatex } from './exact/format';
export * from './mathjson';

export type CalcResult =
  | { status: 'empty' }
  | { status: 'error'; stage: 'parse' | 'evaluate'; message: string; start?: number; end?: number; mathjson?: MathJsonExpr; tokens?: Token[]; ms: number }
  | { status: 'ok'; mathjson: MathJsonExpr; tokens: Token[]; evaluation: Evaluation; approxLatex: string; ms: number };

/** The whole pipeline for one expression row: LaTeX → tokens → MathJSON → exact + approx. */
export function calculate(latex: string): CalcResult {
  if (latex.trim() === '') return { status: 'empty' };
  const t0 = performance.now();
  let tokens: Token[] | undefined;
  let mathjson: MathJsonExpr | undefined;
  try {
    tokens = tokenise(latex);
    mathjson = parseLatex(latex);
    const evaluation = evaluate(mathjson);
    return {
      status: 'ok',
      mathjson,
      tokens,
      evaluation,
      approxLatex: formatApprox(evaluation.approx),
      ms: performance.now() - t0,
    };
  } catch (e) {
    const ms = performance.now() - t0;
    if (e instanceof ParseError) return { status: 'error', stage: 'parse', message: e.message, start: e.start, end: e.end, tokens, ms };
    if (e instanceof EvalError) return { status: 'error', stage: 'evaluate', message: e.message, mathjson, tokens, ms };
    return { status: 'error', stage: 'evaluate', message: e instanceof Error ? e.message : String(e), mathjson, tokens, ms };
  }
}
