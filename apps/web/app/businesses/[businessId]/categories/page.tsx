import { createCategory, deleteCategory } from '@/lib/actions/categories';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { apiFetch } from '@/lib/api';
import { requireActiveSubscription } from '@/lib/subscription-guard';
import type { Category } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
};

export default async function CategoriesPage({ params }: PageProps) {
  const { businessId } = await params;
  await requireActiveSubscription(businessId);

  const categories = await apiFetch<Category[]>(`/businesses/${businessId}/categories`);
  const create = createCategory.bind(null, businessId);

  return (
    <div>
      <PageHeader
        title="Categories"
        crumbs={[
          { label: 'Dashboard', href: `/businesses/${businessId}` },
          { label: 'Categories' },
        ]}
      />

      <div className="admin-main">
        <form action={create} className="admin-panel">
          <div className="admin-panel__head">
            <h2 className="admin-panel__title">Add category</h2>
          </div>
          <div className="admin-panel__body admin-inline-form">
            <div className="admin-inline-form__field">
              <label className="label" htmlFor="name">Category name</label>
              <input className="input" id="name" name="name" required />
            </div>
            <button type="submit" className="btn-primary">Add category</button>
          </div>
        </form>

        <div className="admin-panel">
          <div className="admin-panel__head">
            <h2 className="admin-panel__title">All categories</h2>
          </div>
          <ul className="admin-list">
            {categories.length === 0 && (
              <li className="admin-list__empty">No categories yet.</li>
            )}
            {categories.map((category) => (
              <li key={category.id} className="admin-list__row">
                <span className="admin-list__title">{category.name}</span>
                <form action={deleteCategory.bind(null, businessId, category.id)}>
                  <button type="submit" className="admin-link-danger">Delete</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
