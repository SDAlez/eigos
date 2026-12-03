import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExpressionRow, type InputMode, type ResultDisplay } from './components/ExpressionRow';
import { Inspector } from './components/Inspector';
import { ThemeToggle, type Theme } from './components/ThemeToggle';
import type { InputHandle } from './components/inputs';
import { load, newId, save } from './lib/storage';
import { calculate } from './math';

interface Row {
  id: string;
  latex: string;
  display: ResultDisplay;
}

type SavedRow = Omit<Row, 'id'>;

const EXAMPLES = [
  '1+2\\cdot3',
  '\\frac{1}{\\sqrt{2}}',
  '\\sqrt{8}+\\sqrt{18}',
  '\\left(1+\\sqrt{2}\\right)^{3}',
  '\\frac{2}{1+\\sqrt{3}}',
  '\\sqrt[3]{-54}',
  '0.1+0.2',
  '\\sqrt{1+\\sqrt{2}}',
];

const ROWS_KEY = 'eigos.rows.v2';
/** v1 stored plain LaTeX strings; read once as a fallback */
const ROWS_KEY_V1 = 'eigos.rows.v1';
const MODE_KEY = 'eigos.mode.v1';
const INSPECTOR_KEY = 'eigos.inspector.v1';
/** also read by the inline script in index.html, so the theme is right before React loads */
const THEME_KEY = 'eigos.theme.v1';

const newRow = (latex = '', display: ResultDisplay = 'exact'): Row => ({ id: newId(), latex, display });
const makeRows = (saved: SavedRow[]): Row[] => saved.map((r) => newRow(r.latex, r.display));
const exampleRows = () => makeRows([...EXAMPLES, ''].map((latex) => ({ latex, display: 'exact' })));

function loadRows(): Row[] {
  const saved = load<SavedRow[] | null>(ROWS_KEY, null);
  if (saved?.length) return makeRows(saved);
  const legacy = load<string[] | null>(ROWS_KEY_V1, null);
  if (legacy?.length) return makeRows(legacy.map((latex) => ({ latex, display: 'exact' })));
  return exampleRows();
}

export function App() {
  const [rows, setRows] = useState<Row[]>(loadRows);
  const [mode, setMode] = useState<InputMode>(() => load<InputMode>(MODE_KEY, 'math'));
  const [showInspector, setShowInspector] = useState(() => load(INSPECTOR_KEY, true));
  const [theme, setTheme] = useState<Theme>(() => load<Theme>(THEME_KEY, 'auto'));
  const [activeId, setActiveId] = useState<string | null>(null);

  const inputs = useRef(new Map<string, InputHandle>());
  const pendingFocus = useRef<{ id: string; position: 'start' | 'end' } | null>(null);

  useEffect(() => save(ROWS_KEY, rows.map(({ latex, display }): SavedRow => ({ latex, display }))), [rows]);
  useEffect(() => save(MODE_KEY, mode), [mode]);
  useEffect(() => save(INSPECTOR_KEY, showInspector), [showInspector]);
  useEffect(() => save(THEME_KEY, theme), [theme]);

  // "auto" removes the attribute, so the CSS falls back to the system setting
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme]);

  // focus a row after it has been rendered (new rows, deleting, arrow keys)
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    const handle = inputs.current.get(target.id);
    if (handle) {
      pendingFocus.current = null;
      handle.focus(target.position);
    }
  });

  const results = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculate>>();
    for (const r of rows) map.set(r.id, calculate(r.latex));
    return map;
  }, [rows]);

  const focusRow = useCallback((id: string, position: 'start' | 'end' = 'end') => {
    pendingFocus.current = { id, position };
    setActiveId(id);
    const handle = inputs.current.get(id);
    if (handle) {
      pendingFocus.current = null;
      handle.focus(position);
    }
  }, []);

  const update = (id: string, patch: Partial<SavedRow>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const insertAfter = (id: string) => {
    const row = newRow();
    setRows((rs) => {
      const i = rs.findIndex((r) => r.id === id);
      return [...rs.slice(0, i + 1), row, ...rs.slice(i + 1)];
    });
    pendingFocus.current = { id: row.id, position: 'end' };
    setActiveId(row.id);
  };

  const remove = (id: string, refocus: boolean) => {
    const i = rows.findIndex((r) => r.id === id);
    if (rows.length === 1) {
      update(id, { latex: '' });
      return;
    }
    const neighbour = rows[i - 1] ?? rows[i + 1];
    setRows((rs) => rs.filter((r) => r.id !== id));
    inputs.current.delete(id);
    if (refocus && neighbour) focusRow(neighbour.id, 'end');
    else if (activeId === id) setActiveId(null);
  };

  const move = (id: string, direction: 'up' | 'down') => {
    const i = rows.findIndex((r) => r.id === id);
    const target = rows[direction === 'up' ? i - 1 : i + 1];
    if (target) focusRow(target.id, direction === 'up' ? 'end' : 'start');
  };

  const addExpression = () => {
    const row = newRow();
    setRows((rs) => [...rs, row]);
    pendingFocus.current = { id: row.id, position: 'end' };
    setActiveId(row.id);
  };

  const clearAll = () => {
    const row = newRow();
    setRows([row]);
    inputs.current.clear();
    pendingFocus.current = { id: row.id, position: 'end' };
    setActiveId(row.id);
  };

  const resetExamples = () => {
    inputs.current.clear();
    setRows(exampleRows());
    setActiveId(null);
  };

  const activeIndex = rows.findIndex((r) => r.id === activeId);
  const activeRow = activeIndex >= 0 ? rows[activeIndex] : null;

  return (
    <div className={`app${showInspector ? ' with-inspector' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            λ
          </span>
          <span className="brand-name">Eigos</span>
          <span className="brand-sub">Scientific Calculator</span>
        </div>
        <div className="topbar-actions">
          <div className="segmented" role="radiogroup" aria-label="Input mode">
            <button role="radio" aria-checked={mode === 'math'} className={mode === 'math' ? 'on' : ''} onClick={() => setMode('math')}>
              Maths
            </button>
            <button role="radio" aria-checked={mode === 'latex'} className={mode === 'latex' ? 'on' : ''} onClick={() => setMode('latex')}>
              LaTeX
            </button>
          </div>
          <button
            className={`toggle${showInspector ? ' on' : ''}`}
            aria-pressed={showInspector}
            onClick={() => setShowInspector((v) => !v)}
          >
            Inspector
          </button>
          <ThemeToggle theme={theme} onChange={setTheme} />
        </div>
      </header>

      <main className="workspace">
        <section className="expressions" aria-label="Expressions">
          <div className="list-toolbar">
            <button className="icon-button" onClick={addExpression} title="Add expression" aria-label="Add expression">
              +
            </button>
            <div className="spacer" />
            <button className="text-button" onClick={resetExamples}>
              Examples
            </button>
            <button className="text-button" onClick={clearAll}>
              Clear all
            </button>
          </div>
          <div className="rows">
            {rows.map((row, i) => (
              <ExpressionRow
                key={row.id}
                ref={(h) => {
                  if (h) inputs.current.set(row.id, h);
                }}
                index={i + 1}
                mode={mode}
                active={row.id === activeId}
                value={row.latex}
                result={results.get(row.id)!}
                display={row.display}
                onDisplayChange={(display) => update(row.id, { display })}
                onChange={(latex) => update(row.id, { latex })}
                onEnter={() => insertAfter(row.id)}
                onDeleteEmpty={() => remove(row.id, true)}
                onDelete={() => remove(row.id, false)}
                onArrow={(d) => move(row.id, d)}
                onFocus={() => setActiveId(row.id)}
              />
            ))}
            <button className="rows-filler" onClick={addExpression} aria-label="Add expression" tabIndex={-1} />
          </div>
        </section>

        {showInspector && (
          <Inspector
            index={activeRow ? activeIndex + 1 : null}
            latex={activeRow?.latex ?? ''}
            result={activeRow ? results.get(activeRow.id)! : { status: 'empty' }}
          />
        )}
      </main>
    </div>
  );
}
