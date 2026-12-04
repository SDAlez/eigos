import { makeNumber, type MathJsonExpr, type MathJsonNumber, isNumberNode } from '../mathjson';
import { ParseError, tokenise, type Token } from './tokeniser';

/**
 * LaTeX → MathJSON for real-number arithmetic.
 *
 * Grammar (lowest to highest precedence):
 *   expression := product (('+' | '-') product)*
 *   product    := signed ((('*' | \cdot | \times | '/' | \div) signed) | implicit-factor)*
 *   signed     := ('+' | '-') signed | power
 *   power      := primary ('^' superscript)*        right associative
 *   primary    := number | '(' expression ')' | '[' expression ']' | '{' expression '}'
 *               | \left( expression \right) | \frac A B | \sqrt[n] A
 *
 * `-2^2` is `-(2^2)`, and implicit multiplication (`2\sqrt{3}`, `(1+2)(3)`) binds like `\cdot`.
 */
export function parseLatex(latex: string): MathJsonExpr {
  const parser = new Parser(tokenise(latex));
  if (parser.peek().kind === 'eof') throw new ParseError('Empty expression', 0, 0);
  const expr = parser.parseExpression();
  const tok = parser.peek();
  if (tok.kind !== 'eof') throw new ParseError(unexpectedMessage(tok), tok.start, tok.end);
  return expr;
}

const FRACTION_COMMANDS = new Set(['frac', 'dfrac', 'tfrac', 'cfrac']);
const MULTIPLY_COMMANDS = new Set(['cdot', 'times', 'ast']);
const DIVIDE_COMMANDS = new Set(['div']);
const OPEN: Record<string, string> = { '(': ')', '[': ']' };

function unexpectedMessage(tok: Token): string {
  if (tok.kind === 'eof') return 'Unexpected end of expression';
  if (tok.kind === 'command') return `Unexpected \\${tok.value}`;
  if (tok.value === ')' || tok.value === ']') return 'Unmatched closing parenthesis';
  return `Unexpected "${tok.value}"`;
}

class Parser {
  private pos = 0;

  constructor(private tokens: Token[]) {}

  peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  private next(): Token {
    const tok = this.peek();
    if (tok.kind !== 'eof') this.pos++;
    return tok;
  }

  private isSymbol(value: string, tok = this.peek()): boolean {
    return tok.kind === 'symbol' && tok.value === value;
  }

  private isCommand(name: string, tok = this.peek()): boolean {
    return tok.kind === 'command' && tok.value === name;
  }

  /** Offset of the first token after any run of leading +/− signs. */
  private skipSigns(offset = 0): number {
    const tok = this.peek(offset);
    return this.isSymbol('-', tok) || this.isSymbol('+', tok) ? this.skipSigns(offset + 1) : offset;
  }

  private expectSymbol(value: string, what: string): Token {
    const tok = this.peek();
    if (!this.isSymbol(value)) {
      throw new ParseError(`Expected ${what}`, tok.start, tok.end);
    }
    return this.next();
  }

  parseExpression(): MathJsonExpr {
    const terms: MathJsonExpr[] = [this.parseProduct()];
    while (this.isSymbol('+') || this.isSymbol('-')) {
      const op = this.next();
      if (!this.startsOperand() && !this.isSymbol('-') && !this.isSymbol('+')) {
        throw new ParseError(`Missing value after "${op.value}"`, op.start, op.end);
      }
      const rhs = this.parseProduct();
      terms.push(op.value === '-' ? negate(rhs) : rhs);
    }
    return terms.length === 1 ? terms[0] : ['Add', ...terms];
  }

  private parseProduct(): MathJsonExpr {
    // "2 3" is rejected, but "2^23" (= 2²·3) and "2\\sqrt{3}" are fine
    let startsWithNumber = this.peek(this.skipSigns()).kind === 'number';
    let left = this.parseSigned();
    let lastWasNumberLiteral = startsWithNumber && isNumberNode(left);

    for (;;) {
      const tok = this.peek();
      const isMul = this.isSymbol('*') || (tok.kind === 'command' && MULTIPLY_COMMANDS.has(tok.value));
      const isDiv = this.isSymbol('/') || (tok.kind === 'command' && DIVIDE_COMMANDS.has(tok.value));

      if (isMul || isDiv) {
        this.next();
        if (!this.startsOperand() && !this.isSymbol('-') && !this.isSymbol('+')) {
          throw new ParseError(`Missing value after "${tok.kind === 'command' ? '\\' + tok.value : tok.value}"`, tok.start, tok.end);
        }
        startsWithNumber = this.peek(this.skipSigns()).kind === 'number';
        const right = this.parseSigned();
        lastWasNumberLiteral = startsWithNumber && isNumberNode(right);
        left = isMul ? multiply(left, right) : ['Divide', left, right];
        continue;
      }

      //branch for implicit multiplication
      if (this.startsOperand()) {
        if (lastWasNumberLiteral && tok.kind === 'number') {
          throw new ParseError('Two numbers in a row — add an operator between them', tok.start, tok.end);
        }
        const right = this.parsePower();
        lastWasNumberLiteral = tok.kind === 'number' && isNumberNode(right);
        left = multiply(left, right);
        continue;
      }

      return left;
    }
  }

  private parseSigned(): MathJsonExpr {
    if (this.isSymbol('-')) {
      const op = this.next();
      if (!this.startsOperand() && !this.isSymbol('-') && !this.isSymbol('+')) {
        throw new ParseError('Missing value after "-"', op.start, op.end);
      }
      return negate(this.parseSigned());
    }
    if (this.isSymbol('+')) {
      this.next();
      return this.parseSigned();
    }
    return this.parsePower();
  }

  private parsePower(): MathJsonExpr {
    const base = this.parsePrimary();
    const exponents: MathJsonExpr[] = [];
    while (this.isSymbol('^')) {
      const caret = this.next();
      if (this.peek().kind === 'eof') throw new ParseError('Missing exponent', caret.start, caret.end);
      exponents.push(this.parseSuperscript());
    }
    if (exponents.length === 0) return base;
    // right associative: a^b^c = a^(b^c)
    let exp = exponents[exponents.length - 1];
    for (let k = exponents.length - 2; k >= 0; k--) exp = ['Power', exponents[k], exp];
    return ['Power', base, exp];
  }

  /** The argument of ^: a {group}, a single digit, or a single primary. Also tolerates `2^-1` and `2^(1/2)`. */
  private parseSuperscript(): MathJsonExpr {
    if (this.isSymbol('-')) {
      this.next();
      return negate(this.parseSuperscript());
    }
    if (this.isSymbol('+')) {
      this.next();
      return this.parseSuperscript();
    }
    return this.parseArgument();
  }

  /** A single LaTeX argument: {group}, one digit, or one primary (\frac.., \sqrt.., (..)). */
  private parseArgument(): MathJsonExpr {
    const tok = this.peek();
    if (tok.kind === 'number') return this.takeSingleDigit();
    return this.parsePrimary();
  }

  /** In `2^23` or `\frac12` only the first digit is the argument. */
  private takeSingleDigit(): MathJsonExpr {
    const tok = this.peek();
    if (tok.value.length === 1) {
      this.next();
      return makeNumber(tok.value);
    }
    const digit = tok.value[0];
    if (digit === '.') throw new ParseError('Wrap decimals in braces, e.g. ^{0.5}', tok.start, tok.end);
    this.tokens[this.pos] = { ...tok, value: tok.value.slice(1), start: tok.start + 1 };
    return makeNumber(digit);
  }

  private startsOperand(tok = this.peek()): boolean {
    if (tok.kind === 'number') return true;
    if (tok.kind === 'symbol') return tok.value === '(' || tok.value === '[' || tok.value === '{';
    if (tok.kind === 'command') {
      return (
        tok.value === 'left' ||
        tok.value === 'sqrt' ||
        tok.value === 'placeholder' ||
        FRACTION_COMMANDS.has(tok.value)
      );
    }
    return false;
  }

  private parsePrimary(): MathJsonExpr {
    const tok = this.peek();

    if (tok.kind === 'number') {
      this.next();
      return makeNumber(tok.value);
    }

    if (tok.kind === 'symbol') {
      if (tok.value in OPEN) {
        this.next();
        const close = OPEN[tok.value];
        if (this.isSymbol(close)) throw new ParseError('Empty parentheses', tok.start, this.peek().end);
        const inner = this.parseExpression();
        if (!this.isSymbol(close)) {
          throw new ParseError('Missing closing parenthesis', tok.start, tok.end);
        }
        this.next();
        return inner;
      }
      if (tok.value === '{') return this.parseGroup();
      throw new ParseError(unexpectedMessage(tok), tok.start, tok.end);
    }

    if (tok.kind === 'command') {
      if (FRACTION_COMMANDS.has(tok.value)) {
        this.next();
        const num = this.parseRequiredArgument(tok, 'numerator');
        const den = this.parseRequiredArgument(tok, 'denominator');
        return ['Divide', num, den];
      }

      if (tok.value === 'sqrt') {
        this.next();
        let index: MathJsonExpr | null = null;
        if (this.isSymbol('[')) {
          const open = this.next();
          if (this.isSymbol(']')) {
            this.next(); // \sqrt[]{x} — treat as square root
          } else {
            index = this.parseExpression();
            if (!this.isSymbol(']')) throw new ParseError('Missing "]" after root index', open.start, open.end);
            this.next();
          }
        }
        const radicand = this.parseRequiredArgument(tok, 'radicand');
        return index === null ? ['Sqrt', radicand] : ['Root', radicand, index];
      }

      if (tok.value === 'left') {
        this.next();
        const open = this.next();
        if (!(open.kind === 'symbol' && open.value in OPEN)) {
          throw new ParseError('Unsupported delimiter after \\left', open.start, open.end);
        }
        const close = OPEN[open.value];
        if (this.isCommand('right')) throw new ParseError('Empty parentheses', tok.start, this.peek(1).end);
        const inner = this.parseExpression();
        const right = this.peek();
        if (!this.isCommand('right')) throw new ParseError('Missing closing parenthesis', tok.start, open.end);
        this.next();
        const closeTok = this.next();
        if (!(closeTok.kind === 'symbol' && closeTok.value === close)) {
          throw new ParseError('Missing closing parenthesis', tok.start, right.end);
        }
        return inner;
      }

      if (tok.value === 'placeholder') {
        throw new ParseError('Fill in the empty box', tok.start, tok.end);
      }

      if (tok.value === 'right') throw new ParseError('Unmatched closing parenthesis', tok.start, tok.end);
      throw new ParseError(`Unknown command \\${tok.value}`, tok.start, tok.end);
    }

    throw new ParseError(unexpectedMessage(tok), tok.start, tok.end);
  }

  private parseRequiredArgument(command: Token, what: string): MathJsonExpr {
    const tok = this.peek();
    if (tok.kind === 'eof' || this.isSymbol('}')) {
      throw new ParseError(`\\${command.value} is missing its ${what}`, command.start, command.end);
    }
    return this.parseArgument();
  }

  private parseGroup(): MathJsonExpr {
    const open = this.expectSymbol('{', '"{"');
    if (this.isSymbol('}')) throw new ParseError('Empty group', open.start, this.peek().end);
    const inner = this.parseExpression();
    if (!this.isSymbol('}')) throw new ParseError('Missing "}"', open.start, open.end);
    this.next();
    return inner;
  }
}

function negate(e: MathJsonExpr): MathJsonExpr {
  if (isNumberNode(e)) return negateNumber(e);
  return ['Negate', e];
}

function negateNumber(n: MathJsonNumber): MathJsonNumber {
  if (typeof n === 'number') return n === 0 ? 0 : -n;
  return { num: n.num.startsWith('-') ? n.num.slice(1) : '-' + n.num };
}

function multiply(a: MathJsonExpr, b: MathJsonExpr): MathJsonExpr {
  const left = Array.isArray(a) && a[0] === 'Multiply' ? a.slice(1) : [a];
  return ['Multiply', ...(left as MathJsonExpr[]), b];
}

export { ParseError };
