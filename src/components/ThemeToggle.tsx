export type Theme = 'auto' | 'light' | 'dark';

const NEXT: Record<Theme, Theme> = { auto: 'light', light: 'dark', dark: 'auto' };
const LABEL: Record<Theme, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' };

/** Cycles Auto → Light → Dark. "Auto" follows the system setting. */
export function ThemeToggle({ theme, onChange }: { theme: Theme; onChange(theme: Theme): void }) {
  return (
    <button
      className="theme-toggle"
      onClick={() => onChange(NEXT[theme])}
      title={`Theme: ${LABEL[theme]} — click for ${LABEL[NEXT[theme]]}`}
      aria-label={`Colour theme: ${LABEL[theme]}`}
    >
      <ThemeIcon theme={theme} />
      <span className="theme-label">{LABEL[theme]}</span>
    </button>
  );
}

/** Half-filled circle (auto), sun (light) or crescent moon (dark), drawn in the text colour. */
function ThemeIcon({ theme }: { theme: Theme }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5">
      {theme === 'auto' && (
        <>
          <circle cx="8" cy="8" r="6" />
          <path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor" />
        </>
      )}
      {theme === 'light' && (
        <>
          <circle cx="8" cy="8" r="3" />
          <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6 13 13M3 13l1.4-1.4M11.6 4.4 13 3" />
        </>
      )}
      {theme === 'dark' && <path d="M13.5 9.5A5.5 5.5 0 1 1 6.5 2.5a4.5 4.5 0 0 0 7 7z" />}
    </svg>
  );
}
