import { adjustInventory } from '@/lib/actions/inventory';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { apiFetch } from '@/lib/api';
import { requireActiveSubscription } from '@/lib/subscription-guard';
import type { InventorySnapshot, Product, ProductListResponse } from '@/lib/types';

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

  const productList = await apiFetch<ProductListResponse>(
    `/businesses/${businessId}/products?page=1&pageSize=100`,
  );
  const rows = await loadInventory(businessId, productList.items);

  return (
    <div>
      <PageHeader
        title="Inventory"
        crumbs={[
          { label: 'Dashboard', href: `/businesses/${businessId}` },
          { label: 'Inventory' },
        ]}
      />

      <div className="admin-main">
        <div className="admin-stack">
          {rows.length === 0 && (
            <div className="admin-panel">
              <div className="admin-panel__body">
                <p className="admin-list__empty">Add products first to manage inventory.</p>
              </div>
            </div>
          )}
          {rows.map(({ product, inventory }) => (
            <div key={product.id} className="admin-panel">
              <div className="admin-panel__head">
                <h2 className="admin-panel__title">{product.name}</h2>
              </div>
              <div className="admin-panel__body">
                {inventory !== null ? (
                  <p className="admin-muted">
                    Available {inventory.available} · Reserved {inventory.reserved} · Sold {inventory.sold}
                  </p>
                ) : (
                  <p className="admin-muted">No inventory record.</p>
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
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
