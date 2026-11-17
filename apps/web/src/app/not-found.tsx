import Link from 'next/link';

/** Minimal 404. The full version comes in task 2.4. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground">The page you are looking for does not exist.</p>
      <Link
        href="/"
        className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-4 font-medium text-brand underline-offset-4 transition-colors duration-200 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        Back to home
      </Link>
    </main>
  );
}
