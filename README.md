# Eigos

A Desmos-style calculator for linear algebra. This first milestone is a scientific
calculator with its own LaTeX parser and exact-arithmetic engine.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # math engine tests (vitest)
npm run build
```

## How it works

```
LaTeX ──tokenize──▶ tokens ──parse──▶ MathJSON ──evaluate──▶ exact value + approximation
```

| Folder | What it does |
|---|---|
| `src/math/latex/` | Tokenizer and recursive-descent parser: `+ − · × ÷ /`, `\frac`, `^`, `\sqrt`, `\sqrt[n]`, parentheses, implicit multiplication |
| `src/math/mathjson.ts` | The MathJSON subset: `Add`, `Negate`, `Multiply`, `Divide`, `Power`, `Sqrt`, `Root`, numbers (`{num}` for decimals a float would round) |
| `src/math/exact/` | Exact reals: BigInt rationals × products of radicals, summed. Simplifies `√8 → 2√2`, `1/√2 → √2/2`, rationalizes square-root denominators, and keeps anything else (`√(1+√2)`) exact as an "atom" |
| `src/math/evaluate.ts` | MathJSON → `{ exact, approx }`. Falls back to approx-only when no exact form exists (`2^√2`) or the number is too large |
| `src/components/` | Expression list (MathLive input, no virtual keyboard), plain-LaTeX input mode, and the Inspector |

Real-number semantics: `∛(−8) = −2`, `(−8)^(2/3) = 4`, `√(−1)` → error, `0^0 = 1`.

### Not yet
Constants (π, e), functions (sin, ln, …), variables, complex numbers, matrices, and
denesting (`√(3+2√2) = 1+√2`).
