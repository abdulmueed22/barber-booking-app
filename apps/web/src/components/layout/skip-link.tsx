/** First focusable element on every layout: jumps past the navigation to `#main` (task 11.3, WCAG 2.4.1). */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only z-50 rounded-lg bg-brand px-4 py-3 font-medium text-brand-foreground shadow-md focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
    >
      Skip to main content
    </a>
  );
}
