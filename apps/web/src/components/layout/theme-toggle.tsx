'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { useHydrated } from '@/lib/use-hydrated';

/**
 * Light/dark switch (task 11.3). The theme lives in localStorage, so the server cannot know it: until hydration a
 * same-size placeholder renders, which keeps the markup identical and the layout still.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useHydrated();
  if (!hydrated)
    return <span aria-hidden="true" className={cn('inline-block size-11', className)} />;
  const dark = resolvedTheme === 'dark';
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      className={cn('cursor-pointer', className)}
    >
      {dark ? (
        <Sun aria-hidden="true" className="size-5" />
      ) : (
        <Moon aria-hidden="true" className="size-5" />
      )}
    </Button>
  );
}

/** The same switch as a labelled row in the barber and admin sidebars (task 11.3). */
export function SidebarThemeToggle({
  children,
}: {
  children: (props: ThemeRowProps) => ReactNode;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useHydrated();
  const dark = hydrated && resolvedTheme === 'dark';
  return children({
    label: dark ? 'Light theme' : 'Dark theme',
    icon: dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />,
    onToggle: () => setTheme(dark ? 'light' : 'dark'),
    disabled: !hydrated,
  });
}

export type ThemeRowProps = {
  label: string;
  icon: ReactNode;
  onToggle: () => void;
  disabled: boolean;
};
