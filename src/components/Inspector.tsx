import type { ReactNode } from 'react';
import { formatMathJson, type CalcResult } from '../math';
import { StaticMath } from './StaticMath';

interface Props {
  index: number | null;
  latex: string;
  result: CalcResult;
}

/** Shows every stage of the pipeline for the selected expression. */
export function Inspector({ index, latex, result }: Props) {
  if (index === null) {
    return (
      <aside className="inspector">
        <p className="inspector-empty">Click an expression to inspect how it is parsed and evaluated.</p>
      </aside>
    );
  }

  return (
    <aside className="inspector" aria-label="Inspector">
      <header className="inspector-head">
        <h2>
          Expression <span className="badge">{index}</span>
        </h2>
        {result.status !== 'empty' && <span className="muted">{result.ms.toFixed(2)} ms</span>}
      </header>

      <Section title="LaTeX source">
        {latex === '' ? <p className="muted">Empty</p> : <SourceView latex={latex} result={result} />}
      </Section>

      {result.status === 'error' && (
        <Section title={result.stage === 'parse' ? 'Parse error' : 'Evaluation error'}>
          <p className="error-text">{result.message}</p>
        </Section>
      )}

      {'tokens' in result && result.tokens && (
        <Section title="Tokens">
          <div className="tokens">
            {result.tokens
              .filter((t) => t.kind !== 'eof')
              .map((t, i) => (
                <span key={i} className={`token token-${t.kind}`} title={`${t.kind} @ ${t.start}`}>
                  {t.kind === 'command' ? '\\' + t.value : t.value}
                </span>
              ))}
          </div>
        </Section>
      )}

      {'mathjson' in result && result.mathjson !== undefined && (
        <Section title="MathJSON">
          <pre className="code">{formatMathJson(result.mathjson)}</pre>
        </Section>
      )}

      {result.status === 'ok' && (
        <>
          <Section title="Exact value">
            {result.evaluation.exact ? (
              <>
                <div className="big-math">
                  <StaticMath latex={result.evaluation.exactLatex!} />
                </div>
                <pre className="code code-small">{result.evaluation.exactLatex}</pre>
                <details>
                  <summary>Internal representation</summary>
                  <pre className="code code-small">{JSON.stringify(result.evaluation.exact, null, 2)}</pre>
                </details>
              </>
            ) : (
              <p className="muted">No exact form — {result.evaluation.exactNote}</p>
            )}
          </Section>
          <Section title="Approximation">
            <div className="big-math">
              <StaticMath latex={result.approxLatex} />
            </div>
            <pre className="code code-small">{String(result.evaluation.approx)}</pre>
          </Section>
        </>
      )}
    </aside>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="inspector-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

/** The raw LaTeX, with the span that caused a parse error highlighted. */
function SourceView({ latex, result }: { latex: string; result: CalcResult }) {
  if (result.status === 'error' && result.stage === 'parse' && result.start !== undefined) {
    const start = Math.min(result.start, latex.length);
    const end = Math.max(start, Math.min(result.end ?? start + 1, latex.length));
    return (
      <pre className="code">
        {latex.slice(0, start)}
        <mark className="error-mark">{latex.slice(start, end) || ' '}</mark>
        {latex.slice(end)}
      </pre>
    );
  }
  return <pre className="code">{latex}</pre>;
}
