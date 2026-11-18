import { CalendarCheck, Scissors, Search } from 'lucide-react';

const STEPS = [
  {
    icon: Search,
    title: 'Find a shop',
    text: 'Compare ratings, prices and opening hours near you.',
  },
  {
    icon: CalendarCheck,
    title: 'Pick a time',
    text: 'Choose your services and a free slot that suits you.',
  },
  {
    icon: Scissors,
    title: 'Show up and relax',
    text: 'Your chair is ready when you arrive. No queue.',
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-heading" className="mx-auto w-full max-w-6xl px-4 py-14">
      <h2 id="how-heading" className="font-heading text-2xl font-semibold sm:text-3xl">
        How it works
      </h2>
      <ol className="mt-8 grid gap-6 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, text }, index) => (
          <li
            key={title}
            className="flex gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted">
              <Icon aria-hidden="true" className="size-6 text-brand" />
            </span>
            <div>
              <h3 className="font-semibold">
                <span className="text-muted-foreground tabular-nums">{index + 1}. </span>
                {title}
              </h3>
              <p className="mt-1 text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
