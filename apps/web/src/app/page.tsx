import { HealthStatus } from '@/components/health-status';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

/** Temporary setup-check page (Phase 0). Task 4.3 replaces it with the real home page. */
export default function HomePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md gap-0 overflow-hidden py-0">
        <div aria-hidden="true" className="h-[3px] bg-brand" />
        <CardHeader className="gap-1 py-6">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Barber Booking</h1>
          <p className="text-muted-foreground">Setup check</p>
        </CardHeader>
        <CardContent className="border-t border-border py-6">
          <HealthStatus />
        </CardContent>
      </Card>
    </main>
  );
}
