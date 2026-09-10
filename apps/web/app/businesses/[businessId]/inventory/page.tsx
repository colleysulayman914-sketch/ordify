import { adjustInventory } from '@/lib/actions/inventory';
import { apiFetch } from '@/lib/api';
import { requireActiveSubscription } from '@/lib/subscription-guard';
import type { InventorySnapshot, Product } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
};

async function loadInventory(
  businessId: string,
  products: Product[],
): Promise<{ product: Product; inventory: InventorySnapshot | null }[]> {
  return Promise.all(
    products.map(async (product) => {
      try {
        const inventory = await apiFetch<InventorySnapshot>(
          `/businesses/${businessId}/products/${product.id}/inventory`,
        );
        return { product, inventory };
      } catch {
        return { product, inventory: null };
      }
    }),
  );
}

export default async function InventoryPage({ params }: PageProps) {
  const { businessId } = await params;
  await requireActiveSubscription(businessId);

  const products = await apiFetch<Product[]>(`/businesses/${businessId}/products`);
  const rows = await loadInventory(businessId, products);

  return (
    <div>
      <h1 className="page-title">Inventory</h1>
      <p className="page-subtitle">View and adjust stock per product.</p>

      <div className="mt-8 space-y-6">
        {rows.length === 0 && (
          <p className="card text-[var(--text-muted)]">Add products first to manage inventory.</p>
        )}
        {rows.map(({ product, inventory }) => (
          <div key={product.id} className="card">
            <h2 className="font-semibold text-[var(--text-dark)]">{product.name}</h2>
            {inventory !== null ? (
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Available {inventory.available} · Reserved {inventory.reserved} · Sold {inventory.sold}
              </p>
            ) : (
              <p className="mt-1 text-sm text-[var(--text-muted)]">No inventory record.</p>
            )}
            <form
              action={adjustInventory.bind(null, businessId, product.id)}
              className="inventory-form mt-4"
            >
              <div className="inventory-form__field inventory-form__field--narrow">
                <label className="label" htmlFor={`delta-${product.id}`}>Adjust by (+/-)</label>
                <input className="input" id={`delta-${product.id}`} name="delta" type="number" required />
              </div>
              <div className="inventory-form__field inventory-form__field--grow">
                <label className="label" htmlFor={`note-${product.id}`}>Note</label>
                <input className="input" id={`note-${product.id}`} name="note" />
              </div>
              <button type="submit" className="btn-outline">Apply</button>
            </form>
          </div>
        ))}
      </div>
    </div>
  );
}
