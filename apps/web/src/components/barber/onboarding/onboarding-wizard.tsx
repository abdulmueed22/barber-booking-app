'use client';

import type { MyShop, ShopRequiredItem } from '@barber/shared';
import { ArrowLeft, ArrowRight, Loader2, Send } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { FormAlert } from '@/components/auth/form-alert';
import { AddressForm } from '@/components/barber/address-form';
import { HoursEditor } from '@/components/barber/hours-editor';
import { PhotoManager } from '@/components/barber/photo-manager';
import { ServicesManager } from '@/components/barber/services-manager';
import { ShopDetailsForm } from '@/components/barber/shop-details-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { apiErrorMessage } from '@/lib/form-errors';
import {
  ONBOARDING_STEPS,
  maxAllowedStep,
  onboardingStep,
  readHoursSaved,
  writeHoursSaved,
  type OnboardingStep,
} from '@/lib/onboarding';
import { useMyShop, useSubmitShop } from '@/lib/queries/barber';
import { MissingItems, StepReview } from './step-review';
import { WizardStepper } from './wizard-stepper';

const PATH = '/barber/onboarding';

const STEP_TEXT: Record<OnboardingStep, { title: string; description: string }> = {
  1: { title: 'Shop details', description: 'The name and number customers will see.' },
  2: { title: 'Address and location', description: 'Help customers find your shop.' },
  3: { title: 'Opening hours', description: 'Customers can only book while you are open.' },
  4: { title: 'Services', description: 'Add at least one service customers can book.' },
  5: { title: 'Photos', description: 'Optional, but shops with photos get more bookings.' },
  6: { title: 'Review and submit', description: 'An admin checks new shops before they go live.' },
};

function parseStep(value: string | null): OnboardingStep | null {
  const step = Number(value);
  return Number.isInteger(step) && step >= 1 && step <= ONBOARDING_STEPS.length
    ? (step as OnboardingStep)
    : null;
}

/** Back and Continue. A sticky bar on phones, so the main action is always in reach. */
function ActionBar({ onBack, children }: { onBack?: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:static sm:z-auto sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3">
        {onBack ? (
          <Button type="button" variant="outline" onClick={onBack}>
            <ArrowLeft aria-hidden="true" />
            Back
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-3">{children}</div>
      </div>
    </div>
  );
}

function ContinueButton({ busy, ...props }: { busy: boolean } & React.ComponentProps<'button'>) {
  return (
    <Button type="submit" disabled={busy || props.disabled} aria-busy={busy} {...props}>
      {busy ? (
        <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
      ) : null}
      {busy ? 'Saving…' : 'Continue'}
      {busy ? null : <ArrowRight aria-hidden="true" />}
    </Button>
  );
}

function WizardSkeleton() {
  return (
    <div role="status" aria-label="Loading your shop" className="flex flex-col gap-6">
      <Skeleton className="h-8 w-full rounded-lg" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}

/**
 * The six-step setup at /barber/onboarding (task 3.8). Every step saves before moving on,
 * the step lives in the URL (browser Back works), and a reload resumes at the first unfinished step.
 */
export function OnboardingWizard() {
  const router = useRouter();
  const params = useSearchParams();
  const shopQuery = useMyShop();
  const submit = useSubmitShop();
  const [hoursSavedNow, setHoursSavedNow] = useState(false);
  const [missing, setMissing] = useState<ShopRequiredItem[] | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const shop = shopQuery.data ?? null;
  const hoursSaved = hoursSavedNow || readHoursSaved(shop?.id);
  const first = shopQuery.isSuccess ? onboardingStep(shop, hoursSaved) : null;
  const requested = parseStep(params.get('step'));
  const allowed = first && first !== 'done' ? maxAllowedStep(first) : null;
  const current: OnboardingStep | null =
    allowed === null ? null : requested && requested <= allowed ? requested : allowed;

  useEffect(() => {
    if (first === 'done') router.replace('/barber');
  }, [first, router]);

  useEffect(() => {
    if (current !== null && requested !== current) router.replace(`${PATH}?step=${current}`);
  }, [current, requested, router]);

  useEffect(() => {
    if (current !== null && requested === current) headingRef.current?.focus();
  }, [current, requested]);

  function goTo(step: OnboardingStep) {
    setMissing(null);
    setSubmitError(null);
    router.push(`${PATH}?step=${step}`);
  }

  async function onSubmitShop() {
    setMissing(null);
    setSubmitError(null);
    try {
      await submit.mutateAsync();
      toast.success('Shop submitted for approval');
      router.replace('/barber');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'SHOP_INCOMPLETE') {
        const details = error.details as { missing?: ShopRequiredItem[] } | undefined;
        setMissing(details?.missing ?? []);
      } else {
        setSubmitError(apiErrorMessage(error));
      }
    }
  }

  function renderStep(step: OnboardingStep, data: MyShop | null): ReactNode {
    const text = STEP_TEXT[step];
    const back = step > 1 ? () => goTo((step - 1) as OnboardingStep) : undefined;
    let body: ReactNode;
    switch (step) {
      case 1:
        body = (
          <ShopDetailsForm
            shop={data}
            onSaved={() => goTo(2)}
            actions={(busy) => (
              <ActionBar>
                <ContinueButton busy={busy} />
              </ActionBar>
            )}
          />
        );
        break;
      case 2:
        body = (
          <AddressForm
            shop={data!}
            onSaved={() => goTo(3)}
            actions={(busy) => (
              <ActionBar onBack={back}>
                <ContinueButton busy={busy} />
              </ActionBar>
            )}
          />
        );
        break;
      case 3:
        body = (
          <HoursEditor
            hours={data!.hours}
            onSaved={() => {
              writeHoursSaved(data!.id);
              setHoursSavedNow(true);
              goTo(4);
            }}
            actions={(busy) => (
              <ActionBar onBack={back}>
                <ContinueButton busy={busy} />
              </ActionBar>
            )}
          />
        );
        break;
      case 4: {
        const ready = data!.counts.activeServices > 0;
        body = (
          <div className="flex flex-col gap-6">
            <ServicesManager layout="cards" />
            {ready ? null : (
              <p id="services-hint" className="text-sm text-muted-foreground">
                Add at least one visible service to continue.
              </p>
            )}
            <ActionBar onBack={back}>
              <Button
                type="button"
                disabled={!ready}
                aria-describedby={ready ? undefined : 'services-hint'}
                onClick={() => goTo(5)}
              >
                Continue
                <ArrowRight aria-hidden="true" />
              </Button>
            </ActionBar>
          </div>
        );
        break;
      }
      case 5: {
        const hasPhotos = Boolean(data!.logoUrl || data!.coverUrl || data!.photos.length > 0);
        body = (
          <div className="flex flex-col gap-6">
            <PhotoManager shop={data!} />
            <ActionBar onBack={back}>
              {hasPhotos ? null : (
                <Button type="button" variant="outline" onClick={() => goTo(6)}>
                  Skip for now
                </Button>
              )}
              <Button type="button" onClick={() => goTo(6)}>
                Continue
                <ArrowRight aria-hidden="true" />
              </Button>
            </ActionBar>
          </div>
        );
        break;
      }
      case 6:
        body = (
          <div className="flex flex-col gap-6">
            {missing ? <MissingItems missing={missing} onGo={goTo} /> : null}
            {submitError ? <FormAlert message={submitError} /> : null}
            <StepReview shop={data!} onEdit={goTo} />
            <ActionBar onBack={back}>
              <Button
                type="button"
                size="lg"
                className="bg-brand text-brand-foreground hover:bg-brand/90"
                disabled={submit.isPending}
                aria-busy={submit.isPending}
                onClick={() => void onSubmitShop()}
              >
                {submit.isPending ? (
                  <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                ) : (
                  <Send aria-hidden="true" />
                )}
                Submit for approval
              </Button>
            </ActionBar>
          </div>
        );
        break;
    }

    return (
      <Card className="gap-6 p-5 shadow-sm sm:p-8">
        <div className="flex flex-col gap-1">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="font-heading text-xl font-semibold tracking-tight outline-none sm:text-2xl"
          >
            {text.title}
          </h2>
          <p className="text-muted-foreground">{text.description}</p>
        </div>
        {body}
      </Card>
    );
  }

  let content: ReactNode;
  if (shopQuery.isError) {
    content = (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Your shop could not be loaded.
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void shopQuery.refetch()}
          >
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (current === null) {
    content = <WizardSkeleton />;
  } else {
    content = renderStep(current, shop);
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-8 pb-28 sm:pb-12">
      <div className="flex flex-col gap-4">
        <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
          Set up your shop
        </h1>
        {current !== null ? <WizardStepper current={current} /> : null}
      </div>
      {content}
    </main>
  );
}
