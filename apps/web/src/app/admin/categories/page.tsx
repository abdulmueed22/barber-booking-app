import type { Metadata } from 'next';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { CatalogList } from '@/components/admin/catalog/catalog-list';

export const metadata: Metadata = { title: 'Categories & cities' };

/** The category and city lists the search filters use (task 9.7). */
export default function AdminCategoriesPage() {
  return (
    <>
      <AdminPageHeader
        title="Categories & cities"
        description="Hidden items stay on existing services and shops but leave the filters."
      />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <CatalogList kind="categories" />
        <CatalogList kind="cities" />
      </div>
    </>
  );
}
