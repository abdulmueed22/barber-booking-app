'use client';

import type { StaffMember } from '@barber/shared';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { initials } from '@/components/layout/user-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { cloudinaryImageUrl } from '@/lib/cloudinary';
import { apiErrorMessage } from '@/lib/form-errors';
import { useDeleteStaff, useServices, useStaff, useUpdateStaff } from '@/lib/queries/barber';
import { StaffDialog } from './staff-dialog';

type DialogState = { mode: 'closed' } | { mode: 'add' } | { mode: 'edit'; member: StaffMember };

/** Barbers of the shop as cards, with their services and an Active switch (task 3.9). */
export function StaffManager() {
  const staff = useStaff();
  const services = useServices();
  const update = useUpdateStaff();
  const remove = useDeleteStaff();
  const [dialog, setDialog] = useState<DialogState>({ mode: 'closed' });
  const [deleting, setDeleting] = useState<StaffMember | null>(null);

  async function setActive(member: StaffMember, isActive: boolean) {
    try {
      await update.mutateAsync({ id: member.id, body: { isActive } });
      toast.success(isActive ? `${member.name} is active` : `${member.name} is inactive`);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  }

  if (staff.isPending) {
    return (
      <div role="status" aria-label="Loading staff" className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-40 rounded-xl" />
        ))}
      </div>
    );
  }
  if (staff.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Your staff could not be loaded.
          <Button type="button" variant="outline" size="sm" onClick={() => void staff.refetch()}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {staff.data.length === 1 ? '1 barber' : `${staff.data.length} barbers`}
        </p>
        <Button type="button" onClick={() => setDialog({ mode: 'add' })}>
          <Plus aria-hidden="true" />
          Add barber
        </Button>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2">
        {staff.data.map((member) => (
          <li
            key={member.id}
            className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
          >
            <div className="flex items-start gap-3">
              <Avatar className="size-12">
                {member.photoUrl ? (
                  <AvatarImage src={cloudinaryImageUrl(member.photoUrl, 96)} alt="" />
                ) : null}
                <AvatarFallback className="bg-secondary font-semibold text-secondary-foreground">
                  {initials(member.name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="truncate font-medium">{member.name}</p>
                <div className="flex flex-wrap gap-1.5">
                  {member.isOwner ? <Badge variant="outline">Owner</Badge> : null}
                  {member.isActive ? null : <Badge variant="secondary">Inactive</Badge>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={member.isActive}
                  onCheckedChange={(checked) => void setActive(member, checked)}
                  aria-label={`${member.name} active`}
                  className="cursor-pointer data-[state=checked]:bg-brand"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {member.services.length === 0 ? (
                <p className="text-sm text-muted-foreground">No services assigned</p>
              ) : (
                member.services.map((service) => (
                  <Badge key={service.id} variant="secondary">
                    {service.name}
                  </Badge>
                ))
              )}
            </div>
            <div className="mt-auto flex justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDialog({ mode: 'edit', member })}
              >
                <Pencil aria-hidden="true" />
                Edit<span className="sr-only"> {member.name}</span>
              </Button>
              {member.isOwner ? null : (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeleting(member)}
                >
                  <Trash2 aria-hidden="true" />
                  Delete<span className="sr-only"> {member.name}</span>
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {dialog.mode !== 'closed' ? (
        <StaffDialog
          key={dialog.mode === 'edit' ? dialog.member.id : 'new'}
          open
          onOpenChange={(open) => !open && setDialog({ mode: 'closed' })}
          member={dialog.mode === 'edit' ? dialog.member : undefined}
          services={services.data ?? []}
          onSaved={(saved) =>
            toast.success(dialog.mode === 'edit' ? 'Barber saved' : `${saved.name} added`)
          }
        />
      ) : null}

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && !remove.isPending && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Barbers with bookings cannot be deleted. Make them inactive instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                if (!deleting) return;
                remove.mutate(deleting.id, {
                  onSuccess: () => {
                    toast.success(`${deleting.name} deleted`);
                    setDeleting(null);
                  },
                  onError: (error) => {
                    toast.error(apiErrorMessage(error));
                    setDeleting(null);
                  },
                });
              }}
            >
              {remove.isPending ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
