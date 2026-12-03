# Eigos — project context

Eigos is a Desmos-style web calculator for **linear algebra**: vectors, matrix
transformations of space (animated), matrix calculator, determinants, eigenvectors,
in both **2D and 3D** — and it must also work as a normal scientific calculator.

## Current milestone: scientific calculator (done, first pass)

A Desmos-scientific-like page: header with the project name, a list of expression
rows (text input only, **no on-screen keyboard**), each row shows an exact result and
a decimal approximation. An **Inspector** panel shows every pipeline stage for the
selected row (LaTeX, tokens, MathJSON, exact internal form, approx) — it exists to
test the parser.

### Important decision: our own math engine, no CortexJS Compute Engine
The owner rejected Compute Engine because it does not keep exact values for complex
numbers. So parsing and evaluation are written from scratch:

```
LaTeX ─tokenise─▶ tokens ─parse─▶ MathJSON-style tree ─evaluate─▶ { exact, approx }
```

- `src/math/latex/tokeniser.ts`, `parser.ts` — recursive descent. Supports `+ − · × ÷ /`,
  `\frac` (also `\frac12`), `^` (right-assoc; `2^23` = 2²·3 as in LaTeX), `\sqrt`, `\sqrt[n]`,
  `( )`, `[ ]`, `{ }`, `\left( \right)`, implicit multiplication, unary minus
  (`-2^2 = -4`). Errors are `ParseError` with source positions. Rejects `2 3`.
- `src/math/mathjson.ts` — subset: `Add`, `Negate`, `Multiply`, `Divide`, `Power`, `Sqrt`,
  `Root`; numbers are JS numbers or `{num: "..."}` when a float would round. Subtraction
  is `Add` + negative/`Negate` (MathJSON canonical style).
- `src/math/exact/` — exact reals, **real numbers only for now**:
  - `rational.ts` BigInt fractions; `primes.ts` trial-division factoring.
  - `exact.ts` value = sum of terms `coef · ∏ base^exp`; bases are primes with exp in
    (0,1) or "atoms" (an unsimplifiable positive, primitive sum, e.g. `(1+√2)^(1/2)`).
    Simplifies √8→2√2, 1/√2→√2/2, combines like radicals, expands integer powers of sums,
    rationalises square-root denominators via conjugates; anything else stays exact as an
    atom. Real semantics: ∛(−8)=−2, (−8)^(2/3)=4, √(−1) → domain error, 0^0=1.
    `ExactError` kinds: `domain` (shown as error), `limit`/`unsupported` (fall back to
    approx only, e.g. `2^{\sqrt2}`, `10^{100000}`). Not a CAS: no denesting.
  - `format.ts` exact → LaTeX (leads with a positive term: `\sqrt{3}-1`).
- `src/math/evaluate.ts` — `evaluate()` (exact + approx), `evalFloat()` fallback,
  `formatApprox()` (12 significant digits, scientific beyond 1e12 / below 1e-6).
- `src/math/index.ts` — `calculate(latex)` runs the whole pipeline for one row.
- `src/math/__tests__/` — vitest suites for parser and evaluator.

### UI
- Visual identity ("engineer's notebook", not a Desmos clone): warm paper + ink, graph-paper
  grid behind the Inspector, IBM Plex Sans/Mono (self-hosted via `@fontsource`), one
  highlighter-yellow accent marking the active row, vermilion hatched margin for errors,
  zero-padded mono row indices, Inspector drawn as a numbered pipeline. All colours are
  `light-dark(light, dark)` tokens on `:root` in `src/styles.css`. Theme button in the header
  (`ThemeToggle.tsx`) cycles Auto → Light → Dark: Auto follows the system; Light/Dark set
  `data-theme` on `<html>` (forces `color-scheme`), saved as `eigos.theme.v1` and applied by an
  inline script in `index.html` before first paint.
- Vite + React 19 + TypeScript, MathLive `<math-field>` for input (virtual keyboard
  and menu disabled; fonts via `mathlive/fonts.css`, static rendering via
  `convertLatexToMarkup` + `mathlive/static.css`).
- `src/App.tsx` (row list, focus handling, localStorage persistence of rows/mode/inspector),
  `src/components/inputs.tsx` (MathInput + plain LaTeX input, toggled in the header),
  `ExpressionRow.tsx`, `Inspector.tsx`, `StaticMath.tsx`, `src/styles.css`.
- Each row: input left, result right (vertically centred; wraps below when the expression is
  too wide) with a per-row EXACT / DECIMAL switch (`Row.display`, hidden when both forms read
  the same, Exact disabled when there's no exact form). Rows persist as
  `eigos.rows.v2` = `[{latex, display}]`; v1 (`string[]`) is migrated on load.
- Keys: Enter = new row, Backspace on empty = delete row, ↑/↓ = move between rows
  (MathLive `move-out` event in Maths mode).
  While a `\command` is being typed (MathLive `mode === 'latex'`) it isn't in `mf.value` yet, so
  Enter/Backspace are left to MathLive whenever `getValue('ascii-math')` is non-empty.

## Status
Verified 2026-10-28 with real npm + headless Chrome: `npm install`, `npm test` (17 pass),
`npm run typecheck`, `npm run build` and `npm run dev` all work with the versions in
`package.json` unchanged (mathlive 0.105.3, react 19.3, vite 7.3, vitest 3.2). MathLive
fonts load from `mathlive/fonts.css` (`fontsDirectory = null` is fine), no console
errors; Enter / Backspace-on-empty / ↑↓ row navigation and the LaTeX-mode toggle work.
Known follow-ups: `npm audit` flags mathlive ≤0.109.2 (XSS in markup escaping — matters
once URL sharing exists; fix is 0.111+) and vitest ≤4.1 (dev-only); the bundle is ~1 MB
(MathLive), so code-splitting is worth doing later.

## Roadmap (agreed plan)
1. Calculator core — finish: constants (π, e), functions (sin, ln, …), variables and
   definitions across rows (dependency graph), Desmos-style sliders.
2. Exact **complex** numbers (the reason for the custom engine).
3. Matrices & vectors: parsing `\begin{bmatrix}`, det, inverse, transpose, RREF with
   exact fractions and step-by-step, rank, null/column space, eigen.
   Numerics: math.js and/or ml-matrix where exactness isn't required.
4. 2D view — custom **Canvas 2D** renderer: grid, pan/zoom, vectors as arrows, animated
   linear transformations ((1−t)I + tA), determinant area, eigenvector lines, function plots.
5. 3D view — **Three.js via @react-three/fiber + drei**: arrows, transformed lattice,
   unit cube → parallelepiped (determinant), planes/spans, surfaces.
6. Sharing: compressed URL state (lz-string) + localStorage; later Supabase.
Other planned tools: Zustand (state) if needed, Web Worker + Comlink for heavy math,
Vitest + Playwright for tests, static hosting (Cloudflare Pages / Vercel).

## Owner preferences
- Start simple, build our own solutions where libraries fall short on exactness.
- No symbolic algebra unless it becomes necessary.
- Desmos-like *behaviour* (rows, live results), but an original look — don't copy Desmos 1:1.
- **British spelling** everywhere we choose the words: comments, UI text, docs, test names and our
  own identifiers/file names (`-ise` not `-ize`: `tokenise`, `normaliseDecimal`, `factorise`;
  `colour`, `centre`, `behaviour`; UI says "Maths"). Keep American spelling only where it is
  someone else's API: CSS/HTML/DOM (`color`, `center`, `currentColor`, `autoCapitalize`) and
  library names/values (MathLive's `'math'` mode, `math-field`). Persisted keys/values stay as they are.
