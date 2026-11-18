'use client';

import type { PublicStaff } from '@barber/shared';
import { Users } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { initials } from '@/lib/format';

type Props = {
  staff: PublicStaff[];
  /** A staff id or 'any'. */
  value: string;
  onChange: (value: string) => void;
};

const card =
  'flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm transition-colors duration-200 hover:bg-accent has-[[data-state=checked]]:border-brand has-[[data-state=checked]]:ring-1 has-[[data-state=checked]]:ring-brand motion-reduce:transition-none';

/** Step 2: "Any available barber" or one of the staff who offer every chosen service. */
export function StaffStep({ staff, value, onChange }: Props) {
  return (
    <RadioGroup value={value} onValueChange={onChange} aria-label="Barber" className="gap-2">
      <label htmlFor="staff-any" className={card}>
        <RadioGroupItem id="staff-any" value="any" className="size-5" />
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-full bg-muted text-brand"
        >
          <Users className="size-5" />
        </span>
        <span className="flex flex-col">
          <span className="font-medium">Any available barber</span>
          <span className="text-sm text-muted-foreground">Most times to choose from</span>
        </span>
      </label>
      {staff.map((member) => (
        <label key={member.id} htmlFor={`staff-${member.id}`} className={card}>
          <RadioGroupItem id={`staff-${member.id}`} value={member.id} className="size-5" />
          <Avatar aria-hidden="true" className="size-10">
            {member.photoUrl && <AvatarImage src={member.photoUrl} alt="" />}
            <AvatarFallback>{initials(member.name)}</AvatarFallback>
          </Avatar>
          <span className="font-medium">{member.name}</span>
        </label>
      ))}
    </RadioGroup>
  );
}
