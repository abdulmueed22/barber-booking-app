'use client';

import { MAX_SERVICES_PER_BOOKING, type PublicService } from '@barber/shared';
import { groupServices } from '@/components/shop/services-list';
import { Checkbox } from '@/components/ui/checkbox';
import { formatDuration, formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';

type Props = {
  services: PublicService[];
  selected: readonly string[];
  onToggle: (serviceId: string, checked: boolean) => void;
};

/** Step 1: checkbox cards grouped by category. */
export function ServiceStep({ services, selected, onToggle }: Props) {
  const full = selected.length >= MAX_SERVICES_PER_BOOKING;
  return (
    <div className="flex flex-col gap-6">
      {selected.length === 0 && (
        <p className="text-sm text-muted-foreground">Pick at least one service to continue.</p>
      )}
      {full && (
        <p className="text-sm text-muted-foreground">
          You can book up to {MAX_SERVICES_PER_BOOKING} services at once.
        </p>
      )}
      {groupServices(services).map((group) => (
        <fieldset key={group.name} className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            {group.name}
          </legend>
          {group.items.map((service) => {
            const checked = selected.includes(service.id);
            const disabled = !checked && full;
            const id = `service-${service.id}`;
            return (
              <label
                key={service.id}
                htmlFor={id}
                className={cn(
                  'flex min-h-14 items-start gap-3 rounded-xl border border-border bg-card p-4 shadow-sm transition-colors duration-200 motion-reduce:transition-none',
                  checked && 'border-brand ring-1 ring-brand',
                  disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-accent',
                )}
              >
                <Checkbox
                  id={id}
                  checked={checked}
                  disabled={disabled}
                  onCheckedChange={(value) => onToggle(service.id, value === true)}
                  className="mt-0.5 size-5"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium">{service.name}</span>
                  {service.description && (
                    <span className="line-clamp-2 text-sm text-muted-foreground">
                      {service.description}
                    </span>
                  )}
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {formatDuration(service.durationMin)}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">{formatPrice(service.price)}</span>
              </label>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}
