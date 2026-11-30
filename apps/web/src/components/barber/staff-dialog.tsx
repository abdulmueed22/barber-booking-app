'use client';

import type { ServiceItem, StaffMember } from '@barber/shared';
import { personNameSchema } from '@barber/shared';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { FormAlert } from '@/components/auth/form-alert';
import { ImageUploader } from '@/components/shop/image-uploader';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Label } from '@/components/ui/label';
import { formatDuration } from '@/lib/format';
import { apiErrorMessage } from '@/lib/form-errors';
import { useCreateStaff, useUpdateStaff } from '@/lib/queries/barber';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Editing this member; undefined adds a new one. */
  member?: StaffMember;
  services: readonly ServiceItem[];
  onSaved?: (member: StaffMember) => void;
};

/** Add or edit a barber: name, photo and the services they offer. Mount with a `key` per member. */
export function StaffDialog({ open, onOpenChange, member, services, onSaved }: Props) {
  const id = useId();
  const create = useCreateStaff();
  const update = useUpdateStaff();
  const [name, setName] = useState(member?.name ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>(member?.serviceIds ?? []);
  const [photoPublicId, setPhotoPublicId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const busy = create.isPending || update.isPending;
  const allSelected = services.length > 0 && serviceIds.length === services.length;

  function toggle(serviceId: string, checked: boolean) {
    setServiceIds((ids) =>
      checked ? [...ids, serviceId] : ids.filter((existing) => existing !== serviceId),
    );
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const parsed = personNameSchema.safeParse(name);
    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message ?? 'Enter a name');
      document.getElementById(`${id}-name`)?.focus();
      return;
    }
    setNameError(null);
    try {
      const saved = member
        ? await update.mutateAsync({ id: member.id, body: { name: parsed.data, serviceIds } })
        : await create.mutateAsync({
            name: parsed.data,
            serviceIds,
            ...(photoPublicId ? { photoPublicId } : {}),
          });
      onSaved?.(saved);
      onOpenChange(false);
    } catch (error) {
      setFormError(apiErrorMessage(error));
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{member ? `Edit ${member.name}` : 'Add a barber'}</DialogTitle>
          <DialogDescription>
            Customers can pick a barber when they book. Each barber offers the services you tick.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-5">
          {formError ? <FormAlert message={formError} /> : null}

          <Field data-invalid={!!nameError}>
            <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
            <Input
              id={`${id}-name`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={!!nameError}
              aria-describedby={nameError ? `${id}-name-error` : undefined}
            />
            {nameError ? <FieldError id={`${id}-name-error`}>{nameError}</FieldError> : null}
          </Field>

          <div className="flex flex-col gap-2">
            <ImageUploader
              purpose="staff"
              label="Photo (optional)"
              alt={member ? `${member.name}` : 'New barber'}
              aspect="square"
              currentUrl={member?.photoUrl}
              onUploaded={async (publicId) => {
                if (member) {
                  await update.mutateAsync({ id: member.id, body: { photoPublicId: publicId } });
                } else {
                  setPhotoPublicId(publicId);
                }
              }}
            />
            {!member && photoPublicId ? (
              <p className="flex items-center gap-2 text-sm text-success-text">
                <CheckCircle2 aria-hidden="true" className="size-4" />
                Photo uploaded. It is saved with the barber.
              </p>
            ) : null}
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-medium">Services this barber offers</legend>
            {services.length === 0 ? (
              <p className="text-sm text-muted-foreground">Add services first.</p>
            ) : (
              <>
                <div className="flex min-h-11 items-center gap-3">
                  <Checkbox
                    id={`${id}-all`}
                    checked={allSelected}
                    onCheckedChange={(checked) =>
                      setServiceIds(checked === true ? services.map((s) => s.id) : [])
                    }
                    className="cursor-pointer"
                  />
                  <Label htmlFor={`${id}-all`} className="cursor-pointer font-medium">
                    Select all
                  </Label>
                </div>
                <ul className="flex flex-col gap-1">
                  {services.map((service) => (
                    <li key={service.id} className="flex min-h-11 items-center gap-3">
                      <Checkbox
                        id={`${id}-svc-${service.id}`}
                        checked={serviceIds.includes(service.id)}
                        onCheckedChange={(checked) => toggle(service.id, checked === true)}
                        className="cursor-pointer"
                      />
                      <Label
                        htmlFor={`${id}-svc-${service.id}`}
                        className="cursor-pointer font-normal"
                      >
                        {service.name}
                        <span className="text-muted-foreground tabular-nums">
                          {' '}
                          · {formatDuration(service.durationMin)}
                        </span>
                      </Label>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </fieldset>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy} aria-busy={busy}>
              {busy ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : null}
              {member ? 'Save changes' : 'Add barber'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
