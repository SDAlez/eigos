import { MathfieldElement } from 'mathlive';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

// Fonts come from 'mathlive/fonts.css' (imported in main.tsx), so MathLive doesn't need to fetch them.
MathfieldElement.fontsDirectory = null;
MathfieldElement.soundsDirectory = null;

export interface InputHandle {
  focus(position?: 'start' | 'end'): void;
}

export interface InputProps {
  value: string;
  onChange(latex: string): void;
  onEnter(): void;
  /** Backspace in an empty field */
  onDeleteEmpty(): void;
  onArrow(direction: 'up' | 'down'): void;
  onFocus(): void;
  placeholder?: string;
}

/** WYSIWYG math input (MathLive) with the virtual keyboard and menu turned off. */
export const MathInput = forwardRef<InputHandle, InputProps>(function MathInput(props, ref) {
  const el = useRef<MathfieldElement>(null);
  const latest = useRef(props);
  latest.current = props;

  useImperativeHandle(ref, () => ({
    focus(position = 'end') {
      const mf = el.current;
      if (!mf) return;
      mf.focus();
      mf.position = position === 'end' ? mf.lastOffset : 0;
    },
  }));

  useEffect(() => {
    const mf = el.current!;
    mf.mathVirtualKeyboardPolicy = 'manual';
    mf.menuItems = [];
    mf.smartFence = true;
    mf.smartSuperscript = true;

    const onInput = () => latest.current.onChange(mf.value);
    const onKeyDown = (e: KeyboardEvent) => {
      // After "\" MathLive collects a command ("\frac{") that isn't in mf.value yet, so the
      // row looks empty. While that command has text, leave Enter (commit) and Backspace
      // (erase) to MathLive. ascii-math includes the pending command; value doesn't.
      if (mf.mode === 'latex' && mf.getValue('ascii-math') !== '') return;
      if (e.key === 'Enter') {
        e.preventDefault();
        latest.current.onEnter();
      } else if (e.key === 'Backspace' && mf.value === '') {
        e.preventDefault();
        latest.current.onDeleteEmpty();
      }
    };
    // ArrowUp/Down move between numerator and denominator; MathLive fires
    // "move-out" only when the caret can't move further, which is when we change row.
    const onMoveOut = (e: Event) => {
      const direction = (e as CustomEvent<{ direction: string }>).detail?.direction;
      if (direction === 'upward' || direction === 'downward') {
        e.preventDefault();
        latest.current.onArrow(direction === 'upward' ? 'up' : 'down');
      }
    };
    const onFocus = () => latest.current.onFocus();
    mf.addEventListener('input', onInput);
    mf.addEventListener('keydown', onKeyDown, { capture: true });
    mf.addEventListener('move-out', onMoveOut);
    mf.addEventListener('focus', onFocus);
    return () => {
      mf.removeEventListener('input', onInput);
      mf.removeEventListener('keydown', onKeyDown, { capture: true });
      mf.removeEventListener('move-out', onMoveOut);
      mf.removeEventListener('focus', onFocus);
    };
  }, []);

  // keep the field in sync when the value changes from outside (mode switch, clear all)
  useEffect(() => {
    const mf = el.current!;
    if (mf.value !== props.value) mf.setValue(props.value, { silenceNotifications: true });
  }, [props.value]);

  return <math-field ref={el} className="math-input" aria-label="Expression" />;
});

/** Plain-text LaTeX input, for testing the parser with hand-written LaTeX. */
export const LatexInput = forwardRef<InputHandle, InputProps>(function LatexInput(props, ref) {
  const el = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    focus(position = 'end') {
      const input = el.current;
      if (!input) return;
      input.focus();
      const at = position === 'end' ? input.value.length : 0;
      input.setSelectionRange(at, at);
    },
  }));

  return (
    <input
      ref={el}
      className="latex-input"
      value={props.value}
      placeholder={props.placeholder ?? '\\frac{1}{2}+\\sqrt{3}'}
      spellCheck={false}
      autoComplete="off"
      autoCapitalize="off"
      aria-label="LaTeX expression"
      onChange={(e) => props.onChange(e.target.value)}
      onFocus={props.onFocus}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          props.onEnter();
        } else if (e.key === 'Backspace' && props.value === '') {
          e.preventDefault();
          props.onDeleteEmpty();
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          props.onArrow(e.key === 'ArrowUp' ? 'up' : 'down');
        }
      }}
    />
  );
});
