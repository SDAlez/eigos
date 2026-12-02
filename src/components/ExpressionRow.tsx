import { forwardRef } from 'react';
import type { CalcResult } from '../math';
import { LatexInput, MathInput, type InputHandle, type InputProps } from './inputs';
import { StaticMath } from './StaticMath';

export type InputMode = 'math' | 'latex';
/** Which form of the result a row shows. */
export type ResultDisplay = 'exact' | 'decimal';

interface Props extends InputProps {
  index: number;
  mode: InputMode;
  active: boolean;
  result: CalcResult;
  display: ResultDisplay;
  onDisplayChange(display: ResultDisplay): void;
  onDelete(): void;
}

export const ExpressionRow = forwardRef<InputHandle, Props>(function ExpressionRow(
  { index, mode, active, result, display, onDisplayChange, onDelete, ...inputProps },
  ref,
) {
  const Input = mode === 'math' ? MathInput : LatexInput;
  const hasError = result.status === 'error';
  return (
    <div className={`row${active ? ' is-active' : ''}${hasError ? ' has-error' : ''}`}>
      <div className="row-gutter" aria-hidden>
        <span className="row-index">{String(index).padStart(2, '0')}</span>
      </div>
      <div className="row-body">
        <div className="row-input">
          <Input ref={ref} {...inputProps} />
        </div>
        {result.status === 'ok' && <ResultOutput result={result} display={display} onDisplayChange={onDisplayChange} />}
        {result.status === 'error' && (
          <div className="row-error" role="status">
            <span className="row-error-icon" aria-hidden>
              !
            </span>
            {result.message}
          </div>
        )}
      </div>
      <button className="row-delete" onClick={onDelete} aria-label={`Delete expression ${index}`} title="Delete">
        ×
      </button>
    </div>
  );
});

interface OutputProps {
  result: Extract<CalcResult, { status: 'ok' }>;
  display: ResultDisplay;
  onDisplayChange(display: ResultDisplay): void;
}

/** The result, right of the input, with a per-row Exact / Decimal switch. */
function ResultOutput({ result, display, onDisplayChange }: OutputProps) {
  const { evaluation, approxLatex } = result;
  const { exactLatex } = evaluation;
  // no switch when both forms read the same (e.g. "7")
  const hasChoice = exactLatex !== approxLatex;
  const shown: ResultDisplay = display === 'exact' && exactLatex !== null ? 'exact' : 'decimal';
  const sign = shown === 'exact' || evaluation.exactIsDecimal ? '=' : '≈';

  const option = (value: ResultDisplay, label: string, disabled = false) => (
    <button
      role="radio"
      aria-checked={shown === value}
      className={shown === value ? 'on' : ''}
      disabled={disabled}
      title={disabled ? evaluation.exactNote : undefined}
      // keep the caret in the math field while toggling
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onDisplayChange(value)}
    >
      {label}
    </button>
  );

  return (
    <div className="row-output">
      {hasChoice && (
        <div className="result-switch" role="radiogroup" aria-label="Result form">
          {option('exact', 'Exact', exactLatex === null)}
          {option('decimal', 'Decimal')}
        </div>
      )}
      <span className={`result-value is-${shown}`}>
        <span className="result-sign">{sign}</span>
        <StaticMath latex={shown === 'exact' ? exactLatex! : approxLatex} />
      </span>
    </div>
  );
}
