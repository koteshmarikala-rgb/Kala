/** The mark: a K that is also a person with both arms raised. Keep in step with assets/icon.svg. */
export const Mark = ({ className = '' }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 64 64" className={className}>
    <rect width="64" height="64" rx="15" fill="var(--color-green)" />
    <g transform="translate(6.4 6.4) scale(.8)">
      <circle cx="32.5" cy="14.5" r="6.8" fill="var(--color-marigold)" />
      <path fill="none" stroke="var(--color-canvas)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" d="M15 12V52M53 12C48 24 34 32 15 34M30 31C41 34 49 42 53 52" />
    </g>
  </svg>
);

/** The name in its own drawn letters. It takes the colour of the text around it. */
export const Wordmark = ({ className = '' }: { className?: string }) => (
  <svg aria-hidden viewBox="-1 -2 374 104" className={className} fill="none" stroke="currentColor" strokeWidth="19">
    <path d="M9.5 0V100M74 0C70 30 45 48 9.5 52M36 46C60 54 72 74 76 100M109.5 100V44a34.5 34.5 0 0 1 69 0V100M109.5 67H178.5M213.5 0V100M204 90.5H270M293.5 100V44a34.5 34.5 0 0 1 69 0V100M293.5 67H362.5" />
  </svg>
);
