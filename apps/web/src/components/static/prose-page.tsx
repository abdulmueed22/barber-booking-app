import { Info } from 'lucide-react';
import type { ReactNode } from 'react';

export type TocItem = { id: string; label: string };

/** Layout of the static content pages (task 11.4): readable measure, Playfair title, Inter body. */
export function ProsePage({
  title,
  intro,
  updated,
  demoNotice = false,
  toc,
  children,
}: {
  title: string;
  intro?: ReactNode;
  updated?: string;
  demoNotice?: boolean;
  toc?: readonly TocItem[];
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:py-14">
      <div className="grid gap-10 lg:grid-cols-[1fr_14rem]">
        <article className="flex max-w-prose flex-col gap-6 text-base leading-relaxed">
          <header className="flex flex-col gap-3">
            <h1 className="font-heading text-4xl font-bold tracking-tight">{title}</h1>
            {updated ? (
              <p className="text-sm text-muted-foreground">Last updated {updated}</p>
            ) : null}
            {intro ? <p className="text-lg text-muted-foreground">{intro}</p> : null}
          </header>
          {demoNotice ? (
            <p className="flex gap-3 rounded-xl border border-border bg-muted p-4 text-sm">
              <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
              <span>
                <strong className="font-semibold">Demo project.</strong> This page is a template
                written for a portfolio app. It is not legal advice.
              </span>
            </p>
          ) : null}
          <div className="flex flex-col gap-6 [&_a]:font-medium [&_a]:text-brand [&_a]:underline-offset-4 hover:[&_a]:underline [&_h2]:scroll-mt-24 [&_h2]:font-heading [&_h2]:text-2xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_section]:flex [&_section]:flex-col [&_section]:gap-3">
            {children}
          </div>
        </article>
        {toc && toc.length > 0 ? (
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-24 flex flex-col gap-2 text-sm">
              <p className="font-semibold">On this page</p>
              <ul className="flex flex-col gap-1">
                {toc.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-sm text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none"
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        ) : null}
      </div>
    </main>
  );
}
