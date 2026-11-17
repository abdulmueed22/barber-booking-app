import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';

/** One centered card under the header. Used by the auth pages, /403, 404 and placeholders. */
export function CenteredCard({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <main className="flex flex-1 justify-center px-4 py-10 sm:py-16">
      <Card className="h-fit w-full max-w-md gap-6 p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-2">
          {icon}
          <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
            {title}
          </h1>
          {description && <p className="text-muted-foreground">{description}</p>}
        </div>
        {children}
      </Card>
    </main>
  );
}
