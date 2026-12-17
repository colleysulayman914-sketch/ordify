import Link from 'next/link';
import { deleteProduct } from '@/lib/actions/products';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { AddProductModal } from '@/components/products/AddProductModal';
import { EditProductModal } from '@/components/products/EditProductModal';
import { apiFetch } from '@/lib/api';
import { requireActiveSubscription } from '@/lib/subscription-guard';
import type { Category, ProductListResponse } from '@/lib/types';

const PAGE_SIZE = 10;

type PageProps = {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ q?: string; categoryId?: string; page?: string }>;
};

function formatPrice(cents: number, currency: string) {
  const amount = (cents / 100).toLocaleString('en-US', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  if (currency === 'GMD') return `D${amount}`;
  if (currency === 'USD') return `$${amount}`;
  return `${amount} ${currency}`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function shortId(id: string) {
  return `#${id.replace(/-/g, '').slice(-6).toUpperCase()}`;
}

function buildProductsHref(
  businessId: string,
  opts: { q: string; categoryId: string; page: number },
) {
  const params = new URLSearchParams();
  if (opts.q.trim().length > 0) params.set('q', opts.q.trim());
  if (opts.categoryId.length > 0) params.set('categoryId', opts.categoryId);
  if (opts.page > 1) params.set('page', String(opts.page));
  const qs = params.toString();
  return `/businesses/${businessId}/products${qs.length > 0 ? `?${qs}` : ''}`;
}

export default async function ProductsPage({ params, searchParams }: PageProps) {
  const { businessId } = await params;
  const { q = '', categoryId = '', page: pageRaw = '1' } = await searchParams;
  await requireActiveSubscription(businessId);

  const page = Math.max(1, Number.parseInt(pageRaw, 10) || 1);
  const filtering = q.trim().length > 0 || categoryId.length > 0;
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
  });
  if (q.trim().length > 0) query.set('q', q.trim());
  if (categoryId.length > 0) query.set('categoryId', categoryId);

  const [products, categories] = await Promise.all([
    apiFetch<ProductListResponse>(
      `/businesses/${businessId}/products?${query.toString()}`,
    ),
    apiFetch<Category[]>(`/businesses/${businessId}/categories`),
  ]);

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
  const { items, total, pageCount, summary } = products;
  const from = total === 0 ? 0 : (products.page - 1) * products.pageSize + 1;
  const to = total === 0 ? 0 : from + items.length - 1;
  const currentPage = products.page;

  return (
    <div>
      <PageHeader
        title="Products"
        crumbs={[
          { label: 'Overview', href: `/businesses/${businessId}` },
          { label: 'Products' },
        ]}
        action={
          <div className="products-header-stats">
            <div className="products-stat">
              <div>
                <p className="products-stat__label">Published</p>
                <p className="products-stat__value products-stat__value--teal">
                  {summary.activeCount.toLocaleString()}
                </p>
              </div>
            </div>
            <div className="products-stat">
              <div>
                <p className="products-stat__label">Units in stock</p>
                <p className="products-stat__value products-stat__value--orange">
                  {summary.stockTotal.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        }
      />

      <div className="admin-main">
        <section className="products-toolbar">
          <div className="products-toolbar__intro">
            <div>
              <div className="products-toolbar__title-row">
                <h2 className="products-toolbar__title">Your catalogue</h2>
              </div>
              <p className="products-toolbar__meta">
                {total.toLocaleString()} product{total === 1 ? '' : 's'}
                {filtering
                  ? ` ${total === 1 ? 'matches' : 'match'} your search`
                  : ''}
              </p>
            </div>
          </div>

          <div className="products-toolbar__filters">
            <form className="products-toolbar__filters-form" method="get">
              <input type="hidden" name="page" value="1" />
              <input
                className="products-toolbar__field"
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Search products"
                aria-label="Product name"
              />
              <select
                className="products-toolbar__field"
                name="categoryId"
                defaultValue={categoryId}
                aria-label="Product category"
              >
                <option value="">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              <button type="submit" className="products-toolbar__search-btn" aria-label="Search products">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                </svg>
              </button>
            </form>
            <AddProductModal businessId={businessId} categories={categories} />
          </div>
        </section>

        <section className="admin-panel products-listing">
          <div className="products-listing__head">
            <h2 className="admin-panel__title">Products</h2>
            <p className="products-listing__count">
              {total === 0
                ? filtering
                  ? 'No matches'
                  : 'None yet'
                : `${from}–${to} of ${total}`}
            </p>
          </div>

          <div className="table-scroll">
            <table className="products-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Image</th>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>In stock</th>
                  <th>Added</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 && (
                  <tr>
                    <td colSpan={9} className="products-table__empty">
                      {filtering
                        ? 'No products match this search. Try another name or category.'
                        : 'No products yet. Add your first one and customers can start asking for it on WhatsApp.'}
                    </td>
                  </tr>
                )}
                {items.map((product) => (
                  <tr key={product.id}>
                    <td className="products-table__id">{shortId(product.id)}</td>
                    <td>
                      <div className="products-table__thumb">
                        {product.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={product.imageUrl} alt={product.name} />
                        ) : (
                          <span>{product.name.slice(0, 1).toUpperCase()}</span>
                        )}
                      </div>
                    </td>
                    <td className="products-table__name">{product.name}</td>
                    <td>
                      {product.categoryId
                        ? (categoryMap.get(product.categoryId) ?? '—')
                        : '—'}
                    </td>
                    <td>
                      {formatPrice(product.priceCents, product.currency)}
                      {product.minPriceCents !== null &&
                      product.minPriceCents < product.priceCents ? (
                        <div className="admin-muted products-table__last-price">
                          Last {formatPrice(product.minPriceCents, product.currency)}
                        </div>
                      ) : null}
                    </td>
                    <td>{product.inventory?.available ?? 0}</td>
                    <td>{formatDate(product.createdAt)}</td>
                    <td>
                      <span
                        className={`products-status ${
                          product.active
                            ? 'products-status--approved'
                            : 'products-status--draft'
                        }`}
                      >
                        {product.active ? 'Published' : 'Hidden'}
                      </span>
                    </td>
                    <td className="products-table__actions-cell">
                      <EditProductModal
                        businessId={businessId}
                        product={product}
                        categories={categories}
                      />
                      <form
                        action={deleteProduct.bind(null, businessId, product.id)}
                        className="products-table__actions"
                      >
                        <button type="submit" className="products-table__action" title="Delete">
                          Delete
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pageCount > 1 && (
            <nav className="products-pagination" aria-label="Product pages">
              {currentPage > 1 ? (
                <Link
                  className="products-pagination__btn"
                  href={buildProductsHref(businessId, {
                    q,
                    categoryId,
                    page: currentPage - 1,
                  })}
                >
                  Previous
                </Link>
              ) : (
                <span className="products-pagination__btn products-pagination__btn--disabled">
                  Previous
                </span>
              )}

              <ul className="products-pagination__pages">
                {Array.from({ length: pageCount }, (_, index) => {
                  const pageNumber = index + 1;
                  const active = pageNumber === currentPage;
                  return (
                    <li key={pageNumber}>
                      {active ? (
                        <span
                          className="products-pagination__page products-pagination__page--active"
                          aria-current="page"
                        >
                          {pageNumber}
                        </span>
                      ) : (
                        <Link
                          className="products-pagination__page"
                          href={buildProductsHref(businessId, {
                            q,
                            categoryId,
                            page: pageNumber,
                          })}
                        >
                          {pageNumber}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>

              {currentPage < pageCount ? (
                <Link
                  className="products-pagination__btn"
                  href={buildProductsHref(businessId, {
                    q,
                    categoryId,
                    page: currentPage + 1,
                  })}
                >
                  Next
                </Link>
              ) : (
                <span className="products-pagination__btn products-pagination__btn--disabled">
                  Next
                </span>
              )}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
