'use client';

import type { AdminKbDocument } from '@barber/shared';
import { Loader2 } from 'lucide-react';
import { useId, useState } from 'react';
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
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api';
import { useUpdateKb } from '@/lib/queries/admin-chatbot';

/** Rename a knowledge-base document or show/hide it on /help (task 10.4). */
export function KbEditDialog({
  doc,
  onOpenChange,
}: {
  doc: AdminKbDocument;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const update = useUpdateKb();
  const [title, setTitle] = useState(doc.title);
  const [showInHelp, setShowInHelp] = useState(doc.showInHelp);
  const [error, setError] = useState<string>();

  const submit = async () => {
    const trimmed = title.trim();
    if (trimmed.length < 3) return setError('Use at least 3 characters');
    if (trimmed.length > 200) return setError('Use at most 200 characters');
    setError(undefined);
    const body = {
      ...(trimmed !== doc.title ? { title: trimmed } : {}),
      ...(showInHelp !== doc.showInHelp ? { showInHelp } : {}),
    };
    if (Object.keys(body).length === 0) {
      onOpenChange(false);
      return;
    }
    try {
      await update.mutateAsync({ id: doc.id, ...body });
      toast.success(`Saved ${trimmed}`);
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not save. Please try again.');
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !update.isPending && onOpenChange(next)}>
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
            <DialogTitle>Edit document</DialogTitle>
            <DialogDescription>
              The title names the source under chatbot answers and on the help page.
            </DialogDescription>
          </DialogHeader>
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor={`${id}-title`}>Title</FieldLabel>
            <Input
              id={`${id}-title`}
              className="h-11"
              value={title}
              maxLength={210}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={`${id}-title-error`}
            />
            <FieldError id={`${id}-title-error`} errors={error ? [{ message: error }] : []} />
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
              disabled={update.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="h-11 cursor-pointer" disabled={update.isPending}>
              {update.isPending ? (
                <Loader2 aria-hidden="true" className="motion-safe:animate-spin" />
              ) : null}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
