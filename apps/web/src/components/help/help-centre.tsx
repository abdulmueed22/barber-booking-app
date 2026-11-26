'use client';

import type { HelpDocument } from '@barber/shared';
import { MessageCircle, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { OPEN_CHAT_EVENT } from '@/components/chat/chat-widget';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { parseFaq, type FaqSection } from './parse-faq';

type Item = { value: string; title: string; body: React.ReactNode; text: string };
type Group = { id: string; heading: string | null; docTitle: string; items: Item[] };

/** Markdown headings move down one level so the page keeps one h1. */
const markdownComponents = {
  h1: 'h3',
  h2: 'h4',
  h3: 'h5',
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
    <a href={href} className="text-brand underline underline-offset-2">
      {children}
    </a>
  ),
} as const;

function docBody(doc: HelpDocument): React.ReactNode {
  return /^#{1,6}\s|\*\*|^\s*[-*]\s/m.test(doc.content) ? (
    <div className="flex flex-col gap-3 leading-relaxed [&_h3]:font-heading [&_h3]:text-lg [&_h3]:font-semibold [&_h4]:font-semibold [&_ul]:list-disc [&_ul]:pl-5">
      <ReactMarkdown components={markdownComponents}>{doc.content}</ReactMarkdown>
    </div>
  ) : (
    <p className="leading-relaxed whitespace-pre-line">{doc.content}</p>
  );
}

/** One group per FAQ section (or one per plain document), each with its accordion items. */
export function toGroups(docs: HelpDocument[]): Group[] {
  return docs.flatMap((doc): Group[] => {
    const sections: FaqSection[] | null = parseFaq(doc.content);
    if (!sections) {
      return [
        {
          id: `doc-${doc.id}`,
          heading: null,
          docTitle: doc.title,
          items: [{ value: doc.id, title: doc.title, body: docBody(doc), text: doc.content }],
        },
      ];
    }
    return sections.map((s, si) => ({
      id: si === 0 ? `doc-${doc.id}` : `doc-${doc.id}-s${si}`,
      heading: s.heading,
      docTitle: doc.title,
      items: s.entries.map((e, ei) => ({
        value: `${doc.id}-${si}-${ei}`,
        title: e.question,
        body: <p className="leading-relaxed">{e.answer}</p>,
        text: `${e.question} ${e.answer}`,
      })),
    }));
  });
}

export function HelpCentreSkeleton() {
  return (
    <div role="status" aria-label="Loading help articles" className="flex flex-col gap-3">
      <Skeleton className="h-11 w-full rounded-lg" />
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-14 w-full rounded-lg" />
      ))}
    </div>
  );
}

/** Search + accordion of the help articles (task 10.7). `null` docs = the API failed. */
export function HelpCentre({ docs }: { docs: HelpDocument[] | null }) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string[]>([]);
  const groups = useMemo(() => toGroups(docs ?? []), [docs]);

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      groups
        .map((g) => ({
          ...g,
          items: q ? g.items.filter((it) => it.text.toLowerCase().includes(q)) : g.items,
        }))
        .filter((g) => g.items.length > 0),
    [groups, q],
  );
  const count = visible.reduce((n, g) => n + g.items.length, 0);

  // A chatbot source link (/help#doc-<id>) scrolls to the document and opens a plain document's item.
  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (!hash) return;
    const group = groups.find((g) => g.id === hash);
    if (!group) return;
    requestAnimationFrame(() => {
      if (group.items.length === 1) setOpen([group.items[0]!.value]);
      document.getElementById(hash)?.scrollIntoView({ block: 'start' });
    });
  }, [groups]);

  if (docs === null) {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          Help articles could not be loaded. Please try again later.
        </AlertDescription>
      </Alert>
    );
  }

  const askCard = (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-lg font-semibold">Still stuck?</h2>
        <p className="text-sm text-muted-foreground">
          Ask the assistant. It answers from these articles and our shop listings.
        </p>
      </div>
      <Button
        type="button"
        className="h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
        onClick={() => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))}
      >
        <MessageCircle aria-hidden="true" />
        Ask the assistant
      </Button>
    </div>
  );

  if (groups.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <p className="rounded-xl border border-border bg-card p-6 text-muted-foreground shadow-sm">
          Help articles are coming soon.
        </p>
        {askCard}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-search`} className="text-sm font-medium">
          Search help
        </label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id={`${id}-search`}
            type="search"
            className="h-11 pl-9 text-base"
            placeholder="For example: cancel, review, verify"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-controls={`${id}-list`}
          />
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {q ? `${count} ${count === 1 ? 'answer' : 'answers'} found` : `${count} answers`}
        </p>
      </div>

      <div id={`${id}-list`} className="flex flex-col gap-6">
        {visible.length === 0 ? (
          <p className="text-muted-foreground">No answers match “{query.trim()}”.</p>
        ) : (
          visible.map((g) => (
            <section
              key={g.id}
              id={g.id}
              aria-label={g.heading ?? g.docTitle}
              className="scroll-mt-24"
            >
              {g.heading ? (
                <h2 className="mb-1 font-heading text-xl font-semibold">{g.heading}</h2>
              ) : null}
              <Accordion
                type="multiple"
                value={open}
                onValueChange={setOpen}
                className="rounded-xl border border-border bg-card px-4 shadow-sm"
              >
                {g.items.map((it) => (
                  <AccordionItem key={it.value} value={it.value}>
                    <AccordionTrigger className="min-h-11 cursor-pointer text-left text-base">
                      {it.title}
                    </AccordionTrigger>
                    <AccordionContent className="text-base">{it.body}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </section>
          ))
        )}
      </div>
      {askCard}
    </div>
  );
}
