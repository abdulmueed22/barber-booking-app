'use client';

import { USER_ROLE_LABELS } from '@barber/shared';
import { ExternalLink, Loader2, Save } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from '@/lib/queries/auth';
import { AddressForm } from './address-form';
import { BarberPageHeader, useShop } from './barber-shell';
import { BookingRulesForm } from './booking-rules-form';
import { ChangePasswordForm } from './change-password-form';
import { HoursEditor } from './hours-editor';
import { BrandImages, GalleryManager } from './photo-manager';
import { ServicesManager } from './services-manager';
import { ShopDetailsForm } from './shop-details-form';
import { StaffManager } from './staff-manager';
import { TimeOffList } from './time-off-list';

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const id = `section-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <Card aria-labelledby={id} className="gap-5 rounded-xl p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </Card>
  );
}

function SaveButton({ busy, label = 'Save' }: { busy: boolean; label?: string }) {
  return (
    <Button type="submit" className="w-fit" disabled={busy} aria-busy={busy}>
      {busy ? (
        <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
      ) : (
        <Save aria-hidden="true" />
      )}
      {label}
    </Button>
  );
}

/** /barber: placeholder until the dashboard stats of task 6.5. */
export function DashboardHomeView() {
  const shop = useShop();
  return (
    <>
      <BarberPageHeader title={`Welcome, ${shop.name}`} description="Your shop at a glance." />
      <Section title="Coming soon">
        <p className="text-muted-foreground">
          Today&apos;s bookings and earnings appear here once bookings open (task 6.5). Meanwhile,
          keep your profile, services and hours up to date from the menu.
        </p>
      </Section>
    </>
  );
}

export function ShopProfileView() {
  const shop = useShop();
  return (
    <>
      <BarberPageHeader title="Shop profile" description="What customers see on your shop page." />
      {shop.status === 'approved' && (
        <Link
          href={`/shops/${shop.slug}`}
          className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
        >
          <ExternalLink aria-hidden="true" className="size-4" />
          View public page
        </Link>
      )}
      <Section title="Details">
        <ShopDetailsForm
          key={shop.id}
          shop={shop}
          onSaved={() => toast.success('Details saved')}
          actions={(busy) => <SaveButton busy={busy} label="Save details" />}
        />
      </Section>
      <Section title="Address and location">
        <AddressForm
          shop={shop}
          onSaved={() => toast.success('Address saved')}
          actions={(busy) => <SaveButton busy={busy} label="Save address" />}
        />
      </Section>
      <Section title="Logo and cover">
        <BrandImages shop={shop} />
      </Section>
      <Section title="Gallery" description="Up to 10 photos of your shop and your work.">
        <GalleryManager shop={shop} />
      </Section>
    </>
  );
}

export function ServicesView() {
  return (
    <>
      <BarberPageHeader
        title="Services"
        description="Add, edit, reorder or hide what customers can book."
      />
      <Section title="Your services">
        <ServicesManager />
      </Section>
    </>
  );
}

export function StaffView() {
  return (
    <>
      <BarberPageHeader
        title="Staff"
        description="The barbers in your shop and the services each one offers."
      />
      <StaffManager />
    </>
  );
}

export function HoursView() {
  const shop = useShop();
  return (
    <>
      <BarberPageHeader
        title="Hours & time off"
        description={`Times are in your shop's time zone (${shop.timezone}).`}
      />
      <Section title="Weekly hours">
        <HoursEditor
          hours={shop.hours}
          onSaved={() => toast.success('Hours saved')}
          actions={(busy) => <SaveButton busy={busy} label="Save hours" />}
        />
      </Section>
      <Section title="Booking rules">
        <BookingRulesForm shop={shop} />
      </Section>
      <Section title="Time off" description="Holidays for the whole shop, or a barber's day off.">
        <TimeOffList timezone={shop.timezone} />
      </Section>
    </>
  );
}

export function SettingsView() {
  const me = useMe();
  return (
    <>
      <BarberPageHeader title="Settings" />
      <Section title="Account">
        {me.data ? (
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[8rem_1fr]">
            <dt className="text-sm text-muted-foreground">Name</dt>
            <dd>{me.data.name}</dd>
            <dt className="text-sm text-muted-foreground">Email</dt>
            <dd className="break-all">{me.data.email}</dd>
            <dt className="text-sm text-muted-foreground">Role</dt>
            <dd>{USER_ROLE_LABELS[me.data.role]}</dd>
          </dl>
        ) : (
          <Skeleton role="status" aria-label="Loading account" className="h-20 w-full" />
        )}
      </Section>
      <Section title="Change password" description="Other devices are logged out afterwards.">
        <ChangePasswordForm />
      </Section>
    </>
  );
}
