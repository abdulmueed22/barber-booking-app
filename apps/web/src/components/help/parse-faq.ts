/**
 * Splits knowledge-base text into FAQ entries for /help (task 10.7). A document written as "Q: … / A: …" (like the
 * Q&A PDF) becomes one entry per question, grouped under its section headings. Text without that shape returns
 * null, and the page shows the document whole.
 */
export type FaqEntry = { question: string; answer: string };
export type FaqSection = { heading: string | null; entries: FaqEntry[] };

const Q = /^Q:\s*/;
const A = /^A:\s*/;

/** A short line right before a question, not ending like a sentence, is a section heading. */
function isHeading(line: string, next: string | undefined): boolean {
  return (
    !Q.test(line) &&
    !A.test(line) &&
    line.length <= 60 &&
    !/[.?!:,]$/.test(line) &&
    next !== undefined &&
    Q.test(next)
  );
}

export function parseFaq(text: string): FaqSection[] | null {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.filter((l) => Q.test(l)).length < 2) return null;

  const sections: FaqSection[] = [];
  let section: FaqSection | null = null;
  let entry: FaqEntry | null = null;
  let inAnswer = false;

  const ensureSection = () => {
    if (!section) {
      section = { heading: null, entries: [] };
      sections.push(section);
    }
    return section;
  };

  lines.forEach((line, i) => {
    if (isHeading(line, lines[i + 1])) {
      section = { heading: line, entries: [] };
      sections.push(section);
      entry = null;
      return;
    }
    if (Q.test(line)) {
      entry = { question: line.replace(Q, ''), answer: '' };
      ensureSection().entries.push(entry);
      inAnswer = false;
      return;
    }
    if (!entry) return; // Intro text before the first question.
    if (A.test(line)) {
      inAnswer = true;
      entry.answer = line.replace(A, '');
    } else if (inAnswer) {
      entry.answer += ` ${line}`;
    } else {
      // A question wrapped onto the next line by the PDF.
      entry.question += ` ${line}`;
    }
  });

  const filled = sections.filter((s) => s.entries.length > 0);
  return filled.length > 0 ? filled : null;
}
