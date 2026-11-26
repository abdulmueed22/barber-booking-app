'use client';

import { KB_EXTENSIONS, KB_MAX_BYTES } from '@barber/shared';
import { FileUp, Loader2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api';
import { useUploadKb } from '@/lib/queries/admin-chatbot';
import { cn } from '@/lib/utils';

const FILE_ERRORS = new Set(['KB_FILE_TYPE', 'KB_FILE_TOO_LARGE', 'KB_EMPTY', 'VALIDATION_ERROR']);

/** "faq-v2.pdf" → "faq-v2" */
export const titleFromFile = (name: string) => name.replace(/\.[^.]+$/, '').trim();

/** Checks a picked file before upload: extension and the 2 MB limit. */
export function checkKbFile(file: File): string | undefined {
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!(KB_EXTENSIONS as readonly string[]).includes(ext)) {
    return 'Choose a Markdown (.md), text (.txt) or PDF (.pdf) file';
  }
  if (file.size > KB_MAX_BYTES) return 'The file is larger than 2 MB';
  if (file.size === 0) return 'This file is empty';
  return undefined;
}

/**
 * Upload a knowledge-base file (task 10.4). A real file input styled as a drop area: click or keyboard opens the
 * picker. The new file replaces the current knowledge base once it is indexed.
 */
export function KbUploadDialog({
  open,
  onOpenChange,
  replacesCurrent,
  initialTitle = '',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A document is live, so say this upload replaces it. */
  replacesCurrent: boolean;
  /** Prefilled title (e.g. from an unanswered question in the chat logs). */
  initialTitle?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadKb();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(initialTitle);
  const [showInHelp, setShowInHelp] = useState(true);
  const [errors, setErrors] = useState<{ file?: string; title?: string }>({});

  const pick = (picked: File | undefined) => {
    if (!picked) return;
    setFile(picked);
    setErrors((e) => ({ ...e, file: checkKbFile(picked) }));
    if (!title.trim()) setTitle(titleFromFile(picked.name).slice(0, 200));
  };

  const submit = async () => {
    const next: typeof errors = {};
    if (!file) next.file = 'Choose a file to upload';
    else next.file = checkKbFile(file);
    const trimmed = title.trim();
    if (trimmed && trimmed.length < 3) next.title = 'Use at least 3 characters';
    else if (trimmed.length > 200) next.title = 'Use at most 200 characters';
    setErrors(next);
    if (next.file || next.title || !file) return;
    try {
      await upload.mutateAsync({ file, title: trimmed, showInHelp });
      toast.success('Uploaded. Indexing has started.');
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiError && FILE_ERRORS.has(error.code)) {
        setErrors({ file: error.message });
      } else {
        toast.error(
          error instanceof ApiError ? error.message : 'Could not upload. Please try again.',
        );
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !upload.isPending && onOpenChange(next)}>
      <DialogContent>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>Upload knowledge base</DialogTitle>
            <DialogDescription>
              {replacesCurrent
                ? 'This file replaces the current knowledge base once it is indexed. Until then the current one keeps answering.'
                : 'The chatbot answers platform questions from this file.'}
            </DialogDescription>
          </DialogHeader>

          <Field data-invalid={!!errors.file}>
            <FieldLabel htmlFor={`${id}-file`}>File</FieldLabel>
            <input
              ref={inputRef}
              id={`${id}-file`}
              type="file"
              accept=".md,.txt,.pdf,text/markdown,text/plain,application/pdf"
              className="peer sr-only"
              aria-invalid={!!errors.file}
              aria-describedby={`${id}-file-help ${id}-file-error`}
              onChange={(e) => pick(e.target.files?.[0])}
            />
            <label
              htmlFor={`${id}-file`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                pick(e.dataTransfer.files[0]);
              }}
              className={cn(
                'flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-muted px-4 py-5 text-center transition-colors duration-200 hover:border-brand',
                'peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 peer-focus-visible:outline-none',
                errors.file && 'border-destructive',
              )}
            >
              <FileUp aria-hidden="true" className="size-6 text-muted-foreground" />
              {file ? (
                <span className="font-medium break-all">{file.name}</span>
              ) : (
                <span className="font-medium">Choose a file or drop it here</span>
              )}
            </label>
            <FieldDescription id={`${id}-file-help`}>
              Markdown, text or PDF, up to 2 MB.
            </FieldDescription>
            <FieldError
              id={`${id}-file-error`}
              errors={errors.file ? [{ message: errors.file }] : []}
            />
          </Field>

          <Field data-invalid={!!errors.title}>
            <FieldLabel htmlFor={`${id}-title`}>Title</FieldLabel>
            <Input
              id={`${id}-title`}
              className="h-11"
              value={title}
              maxLength={210}
              placeholder="Taken from the file name"
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={!!errors.title}
              aria-describedby={`${id}-title-error`}
            />
            <FieldError
              id={`${id}-title-error`}
              errors={errors.title ? [{ message: errors.title }] : []}
            />
          </Field>

          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <Switch
              checked={showInHelp}
              onCheckedChange={setShowInHelp}
              aria-label="Show on help page"
            />
            Show on the help page
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-11 cursor-pointer"
              disabled={upload.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="h-11 cursor-pointer" disabled={upload.isPending}>
              {upload.isPending ? (
                <Loader2 aria-hidden="true" className="motion-safe:animate-spin" />
              ) : null}
              Upload
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
