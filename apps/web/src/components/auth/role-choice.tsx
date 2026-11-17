'use client';

import { REGISTER_ROLES, type RegisterRole } from '@barber/shared';
import { Check, Store, User, type LucideIcon } from 'lucide-react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';

const OPTIONS: Record<RegisterRole, { label: string; description: string; icon: LucideIcon }> = {
  customer: {
    label: 'Customer',
    description: 'Book haircuts and manage appointments',
    icon: User,
  },
  barber: {
    label: 'Barber',
    description: 'List your barbershop and take bookings',
    icon: Store,
  },
};

type RoleChoiceProps = {
  value: RegisterRole;
  onChange: (role: RegisterRole) => void;
};

/**
 * Account type as two selectable cards (a Radix radio group: arrow keys move between them).
 * The selected card gets a brand border, a ring and a check icon, so colour is never the only cue.
 */
export function RoleChoice({ value, onChange }: RoleChoiceProps) {
  return (
    <RadioGroupPrimitive.Root
      aria-label="Account type"
      value={value}
      onValueChange={(next) => onChange(next as RegisterRole)}
      className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2"
    >
      {REGISTER_ROLES.map((role) => {
        const { label, description, icon: Icon } = OPTIONS[role];
        return (
          <RadioGroupPrimitive.Item
            key={role}
            value={role}
            className="group relative flex min-h-11 cursor-pointer flex-col items-start gap-1 rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-[border-color,box-shadow] duration-200 outline-none hover:border-brand/60 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=checked]:border-brand data-[state=checked]:ring-2 data-[state=checked]:ring-ring/40"
          >
            <span className="flex w-full items-center justify-between">
              <Icon aria-hidden="true" className="size-5 text-brand" />
              <Check
                aria-hidden="true"
                className="size-5 text-brand opacity-0 transition-opacity duration-200 group-data-[state=checked]:opacity-100"
              />
            </span>
            <span className="font-semibold">{label}</span>
            <span className="text-sm text-muted-foreground">{description}</span>
          </RadioGroupPrimitive.Item>
        );
      })}
    </RadioGroupPrimitive.Root>
  );
}
