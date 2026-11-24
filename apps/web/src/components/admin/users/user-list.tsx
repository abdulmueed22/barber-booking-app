'use client';

import { USER_ROLE_LABELS, userRoleSchema, type AdminUserListItem } from '@barber/shared';
import { Users } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { adminDate, pageParam } from '@/lib/admin-format';
import { initials } from '@/lib/format';
import { useAdminUsers } from '@/lib/queries/admin';
import { DataTable, type DataColumn } from '../data-table';
import { DataTablePagination } from '../data-table-pagination';
import { SearchInput } from '../search-input';
import { ShopStatusBadge, UserStatusBadge } from '../status-badge';
import { useUrlState } from '../use-url-state';

const linkClass =
  'cursor-pointer underline-offset-4 hover:text-brand hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none';

const COLUMNS: DataColumn<AdminUserListItem>[] = [
  {
    key: 'user',
    header: 'User',
    cell: (u) => (
      <span className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold"
        >
          {initials(u.name)}
        </span>
        <span className="flex min-w-0 flex-col">
          <Link href={`/admin/users/${u.id}`} className={`truncate font-medium ${linkClass}`}>
            {u.name}
          </Link>
          <span className="truncate text-sm text-muted-foreground">{u.email}</span>
        </span>
      </span>
    ),
  },
  { key: 'role', header: 'Role', cell: (u) => USER_ROLE_LABELS[u.role] },
  {
    key: 'shop',
    header: 'Shop',
    cell: (u) =>
      u.shop ? (
        <span className="flex flex-col items-start gap-1">
          <Link href={`/admin/shops/${u.shop.id}`} className={linkClass}>
            {u.shop.name}
          </Link>
          <ShopStatusBadge status={u.shop.status} />
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    key: 'joined',
    header: 'Joined',
    className: 'tabular-nums whitespace-nowrap',
    cell: (u) => adminDate(u.createdAt),
  },
  {
    key: 'login',
    header: 'Last login',
    className: 'tabular-nums whitespace-nowrap',
    cell: (u) => adminDate(u.lastLoginAt),
  },
  { key: 'status', header: 'Status', cell: (u) => <UserStatusBadge isActive={u.isActive} /> },
  {
    key: 'actions',
    header: '',
    className: 'text-right',
    hideLabelOnMobile: true,
    cell: (u) => (
      <Link
        href={`/admin/users/${u.id}`}
        className="inline-flex h-11 cursor-pointer items-center justify-center rounded-lg border border-border px-4 text-sm font-medium transition-colors duration-200 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        View<span className="sr-only"> {u.name}</span>
      </Link>
    ),
  },
];

/** `/admin/users` (task 9.3): search, role and status filters in the URL. */
export function UserList() {
  const id = useId();
  const url = useUrlState();
  const q = url.get('q') ?? '';
  const roleParse = userRoleSchema.safeParse(url.get('role'));
  const role = roleParse.success ? roleParse.data : undefined;
  const statusParam = url.get('status');
  const status = statusParam === 'active' || statusParam === 'inactive' ? statusParam : undefined;
  const page = pageParam(url.get('page') ?? null);
  const list = useAdminUsers({ q: q || undefined, role, status, page });
  const filtered = Boolean(q || role || status);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
        <SearchInput
          label="Search users"
          placeholder="Name or email"
          value={q}
          onChange={(value) => url.set({ q: value })}
        />
        <div className="flex items-center gap-2">
          <Label htmlFor={`${id}-role`} className="sr-only">
            Role
          </Label>
          <NativeSelect
            id={`${id}-role`}
            className="h-11"
            value={role ?? ''}
            onChange={(e) => url.set({ role: e.target.value })}
          >
            <NativeSelectOption value="">All roles</NativeSelectOption>
            <NativeSelectOption value="customer">Customers</NativeSelectOption>
            <NativeSelectOption value="barber">Barbers</NativeSelectOption>
            <NativeSelectOption value="admin">Admins</NativeSelectOption>
          </NativeSelect>
        </div>
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Account status"
          value={status ?? 'all'}
          onValueChange={(value) => value && url.set({ status: value === 'all' ? null : value })}
        >
          <ToggleGroupItem value="all" className="h-11 cursor-pointer px-4">
            All
          </ToggleGroupItem>
          <ToggleGroupItem value="active" className="h-11 cursor-pointer px-4">
            Active
          </ToggleGroupItem>
          <ToggleGroupItem value="inactive" className="h-11 cursor-pointer px-4">
            Deactivated
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <DataTable
        label="Users"
        columns={COLUMNS}
        rows={list.data?.data}
        rowKey={(u) => u.id}
        isLoading={list.isPending}
        error={list.error}
        onRetry={() => void list.refetch()}
        empty={{
          icon: Users,
          title: filtered ? 'No users match these filters' : 'No users yet',
          action: filtered ? (
            <Button
              type="button"
              variant="outline"
              className="mt-2 h-11 cursor-pointer"
              onClick={() => url.set({ q: null, role: null, status: null })}
            >
              Clear filters
            </Button>
          ) : undefined,
        }}
      />

      {list.data ? (
        <DataTablePagination
          page={list.data.meta.page}
          limit={list.data.meta.limit}
          total={list.data.meta.total}
          onPageChange={(p) => url.set({ page: p })}
        />
      ) : null}
    </div>
  );
}
