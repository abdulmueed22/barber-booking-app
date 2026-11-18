import type { PublicService, PublicStaff } from '@barber/shared';
import Image from 'next/image';
import { initials } from '@/lib/format';
import { cloudinaryImageUrl } from '@/lib/cloudinary';

export function StaffList({
  staff,
  services,
}: {
  staff: PublicStaff[];
  services: PublicService[];
}) {
  const names = new Map(services.map((s) => [s.id, s.name]));
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {staff.map((member) => {
        const offered = member.serviceIds.flatMap((id) => names.get(id) ?? []);
        return (
          <li
            key={member.id}
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-sm"
          >
            {member.photoUrl ? (
              <Image
                src={cloudinaryImageUrl(member.photoUrl, 96)}
                alt=""
                width={48}
                height={48}
                className="size-12 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary font-semibold text-secondary-foreground"
              >
                {initials(member.name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="font-medium">{member.name}</p>
              {offered.length > 0 && (
                <p className="text-sm text-muted-foreground">{offered.join(', ')}</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
