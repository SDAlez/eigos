export type TokenKind = 'number' | 'command' | 'symbol' | 'eof';

export interface Token {
  kind: TokenKind;
  /** number text, command name without the backslash, or the symbol itself */
  value: string;
  /** index in the source string */
  start: number;
  end: number;
}

export class ParseError extends Error {
  constructor(
    message: string,
    public readonly start: number,
    public readonly end: number = start + 1,
  ) {
    super(message);
    this.name = 'ParseError';
  }
}

/** Commands that only add spacing and carry no meaning. */
const SPACING_COMMANDS = new Set([',', ';', ':', '!', ' ', 'quad', 'qquad', 'displaystyle', 'textstyle']);

export function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];

    if (/\s/.test(ch) || ch === '~') {
      i++;
      continue;
    }

    if (ch === '\\') {
      const start = i;
      i++;
      if (i >= src.length) throw new ParseError('Lone backslash', start);
      let name: string;
      if (/[a-zA-Z]/.test(src[i])) {
        let j = i;
        while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
        name = src.slice(i, j);
        i = j;
      } else {
        name = src[i];
        i++;
      }
      if (SPACING_COMMANDS.has(name)) continue;
      tokens.push({ kind: 'command', value: name, start, end: i });
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const start = i;
      let sawDot = false;
      let sawDigit = false;
      while (i < src.length && /[0-9.]/.test(src[i])) {
        if (src[i] === '.') {
          if (sawDot) throw new ParseError('A number can only have one decimal point', i);
          sawDot = true;
        } else {
          sawDigit = true;
        }
        i++;
      }
      if (!sawDigit) throw new ParseError('Expected a digit', start, i);
      tokens.push({ kind: 'number', value: src.slice(start, i), start, end: i });
      continue;
    }

    tokens.push({ kind: 'symbol', value: ch, start: i, end: i + 1 });
    i++;
  }
  tokens.push({ kind: 'eof', value: '', start: src.length, end: src.length });
  return tokens;
}
