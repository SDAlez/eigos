import { convertLatexToMarkup } from 'mathlive';
import { useMemo } from 'react';

/** Read-only rendered LaTeX. */
export function StaticMath({ latex, className }: { latex: string; className?: string }) {
  const html = useMemo(() => {
    try {
      return convertLatexToMarkup(latex);
    } catch {
      return null;
    }
  }, [latex]);
  if (html === null) return <code className={className}>{latex}</code>;
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
