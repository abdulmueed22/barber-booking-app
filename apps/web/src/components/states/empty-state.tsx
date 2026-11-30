import type { ReactNode } from 'react';

/** Shared empty state (task 11.1): what is missing and the next step. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-10 text-center ${className}`}
    >
      {icon ? (
        <span aria-hidden="true" className="text-muted-foreground [&>svg]:size-10">
          {icon}
        </span>
      ) : null}
      <h2 className="font-heading text-lg font-semibold">{title}</h2>
      {description ? <p className="max-w-prose text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-1 w-full sm:w-auto">{action}</div> : null}
    </div>
  );
}
