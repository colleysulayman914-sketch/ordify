import { createProduct, deleteProduct } from '@/lib/actions/products';
import { apiFetch } from '@/lib/api';
import { requireActiveSubscription } from '@/lib/subscription-guard';
import type { Category, Product } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
};

function formatPrice(cents: number, currency: string) {
  return `${(cents / 100).toFixed(2)} ${currency}`;
}

export default async function ProductsPage({ params }: PageProps) {
  const { businessId } = await params;
  await requireActiveSubscription(businessId);

  const [products, categories] = await Promise.all([
    apiFetch<Product[]>(`/businesses/${businessId}/products`),
    apiFetch<Category[]>(`/businesses/${businessId}/categories`),
  ]);

  const create = createProduct.bind(null, businessId);

  return (
    <div>
      <h1 className="page-title">Products</h1>
      <p className="page-subtitle">Manage your catalogue items.</p>

      <form action={create} className="card mt-8 grid gap-4 md:grid-cols-2">
        <h2 className="md:col-span-2 text-lg font-semibold text-[var(--text-dark)]">Add product</h2>
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input className="input" id="name" name="name" required />
        </div>
        <div>
          <label className="label" htmlFor="priceGmd">Price (GMD)</label>
          <input className="input" id="priceGmd" name="priceGmd" type="number" min="0" step="0.01" required />
        </div>
        <div>
          <label className="label" htmlFor="sku">SKU</label>
          <input className="input" id="sku" name="sku" />
        </div>
        <div>
          <label className="label" htmlFor="categoryId">Category</label>
          <select className="input" id="categoryId" name="categoryId">
            <option value="">None</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="label" htmlFor="description">Description</label>
          <textarea className="input" id="description" name="description" rows={2} />
        </div>
        <div>
          <label className="label" htmlFor="initialAvailable">Initial stock</label>
          <input className="input" id="initialAvailable" name="initialAvailable" type="number" min="0" defaultValue="0" />
        </div>
        <div>
          <label className="label" htmlFor="minStock">Min stock alert</label>
          <input className="input" id="minStock" name="minStock" type="number" min="0" defaultValue="0" />
        </div>
        <div className="md:col-span-2">
          <button type="submit" className="btn-primary">Create product</button>
        </div>
      </form>

      <div className="card mt-8 table-scroll p-0">
        <table className="data-table min-w-[640px] w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[#fafafa] text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Price</th>
              <th className="px-4 py-3 font-medium">Stock</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {products.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-[var(--text-muted)]">No products yet.</td>
              </tr>
            )}
            {products.map((product) => (
              <tr key={product.id} className="border-b border-[var(--border)]">
                <td className="px-4 py-3 font-medium">{product.name}</td>
                <td className="px-4 py-3">{formatPrice(product.priceCents, product.currency)}</td>
                <td className="px-4 py-3">{product.inventory?.available ?? '—'}</td>
                <td className="px-4 py-3">{product.active ? 'Active' : 'Disabled'}</td>
                <td className="px-4 py-3 text-right">
                  <form action={deleteProduct.bind(null, businessId, product.id)}>
                    <button type="submit" className="text-sm font-medium text-red-600 hover:underline">
                      Delete
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
