'use client';

import { List, Map as MapIcon } from 'lucide-react';
import { useSearchNavigation } from '@/components/search/search-navigation';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

/** List or map of the same results. Writes `view=map`, or removes `view`. Keeps the page. */
export function ViewToggle() {
  const { state, navigate } = useSearchNavigation();
  const value = state.view === 'map' ? 'map' : 'list';
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      value={value}
      aria-label="Results view"
      onValueChange={(next) => {
        if (!next || next === value) return;
        const { view: _view, ...rest } = state;
        navigate(next === 'map' ? { ...rest, page: 1, view: 'map' } : { ...rest, page: 1 });
      }}
    >
      <ToggleGroupItem value="list" className="h-11 cursor-pointer gap-1.5 px-3">
        <List aria-hidden="true" />
        List
      </ToggleGroupItem>
      <ToggleGroupItem value="map" className="h-11 cursor-pointer gap-1.5 px-3">
        <MapIcon aria-hidden="true" />
        Map
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
