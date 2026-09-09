import { createCategory, deleteCategory } from '@/lib/actions/categories';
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
      <h1 className="page-title">Categories</h1>
      <p className="page-subtitle">Group products for easier browsing.</p>

      <form action={create} className="card mt-8 flex flex-wrap items-end gap-4">
        <div className="min-w-[240px] flex-1">
          <label className="label" htmlFor="name">Category name</label>
          <input className="input" id="name" name="name" required />
        </div>
        <button type="submit" className="btn-primary">Add category</button>
      </form>

      <ul className="mt-8 space-y-3">
        {categories.length === 0 && <li className="card text-[var(--text-muted)]">No categories yet.</li>}
        {categories.map((category) => (
          <li key={category.id} className="card flex items-center justify-between">
            <span className="font-medium">{category.name}</span>
            <form action={deleteCategory.bind(null, businessId, category.id)}>
              <button type="submit" className="text-sm font-medium text-red-600 hover:underline">
                Delete
              </button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
