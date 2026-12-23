/** The mark: a stage arch that is also an A, with someone in the light. Keep in step with assets/icon.svg. */
export const Mark = ({ className = '' }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 64 64" className={className}>
    <rect width="64" height="64" rx="15" fill="var(--color-green)" />
    <g fill="none" stroke="var(--color-canvas)" strokeWidth="7.2"><path d="M16 51.2V28.8a16 16 0 0 1 32 0V51.2M16 40H48" /></g>
    <circle cx="32" cy="28" r="5.2" fill="var(--color-marigold)" />
  </svg>
);

/** The name in its own drawn letters. It takes the colour of the text around it. */
export const Wordmark = ({ className = '' }: { className?: string }) => (
  <svg aria-hidden viewBox="-1 -2 602 104" className={className} fill="none" stroke="currentColor" strokeWidth="19">
    <path d="M9.5 100V44a34.5 34.5 0 0 1 69 0V100M9.5 67H78.5M113.5 100V9.5H146a23 23 0 0 1 0 46H113.5M301.5 100V44a34.5 34.5 0 0 1 69 0V100M301.5 67H370.5M583 26A41 41 0 1 0 589 56H550" />
    <path fill="currentColor" stroke="none" d="M140 58H162L187 100H164.5ZM194 0H276V19H244.5V100H225.5V19H194ZM396 100V0H416L463 68V0H482V100H462L415 32V100Z" />
  </svg>
);
