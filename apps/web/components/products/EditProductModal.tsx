'use client';

import { useActionState, useEffect, useId, useRef, useState } from 'react';
import { updateProduct, type UpdateProductState } from '@/lib/actions/products';
import { keepValuesOnSubmit } from '@/lib/forms';
import type { Category, Product } from '@/lib/types';

type Props = {
  businessId: string;
  product: Product;
  categories: Category[];
};

const initial: UpdateProductState = { error: null, saved: false };

function centsToGmd(cents: number | null): string {
  return cents === null ? '' : String(cents / 100);
}

export function EditProductModal({ businessId, product, categories }: Props) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const [state, action, pending] = useActionState(
    async (prev: UpdateProductState, formData: FormData) => {
      const next = await updateProduct(businessId, product.id, prev, formData);
      if (next.saved) setOpen(false);
      return next;
    },
    initial,
  );

  useEffect(() => {
    if (!open) return;
    firstFieldRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const field = (suffix: string) => `edit-${product.id}-${suffix}`;

  return (
    <>
      <button
        type="button"
        className="products-table__action"
        onClick={() => setOpen(true)}
      >
        Edit
      </button>

      {open && (
        <div className="admin-modal" role="presentation">
          <button
            type="button"
            className="admin-modal__backdrop"
            aria-label="Close dialog"
            onClick={() => setOpen(false)}
          />
          <div
            className="admin-modal__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <div className="admin-modal__head">
              <h2 id={titleId} className="admin-modal__title">
                Edit {product.name}
              </h2>
              <button
                type="button"
                className="admin-modal__close"
                aria-label="Close"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>

            <form
              onSubmit={keepValuesOnSubmit(action)}
              className="admin-modal__body admin-form-grid"
            >
              <div>
                <label className="label" htmlFor={field('name')}>
                  Name
                </label>
                <input
                  ref={firstFieldRef}
                  className="input"
                  id={field('name')}
                  name="name"
                  defaultValue={product.name}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor={field('price')}>
                  First price (GMD)
                </label>
                <input
                  className="input"
                  id={field('price')}
                  name="priceGmd"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={centsToGmd(product.priceCents)}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor={field('min-price')}>
                  Last price (GMD, optional)
                </label>
                <input
                  className="input"
                  id={field('min-price')}
                  name="minPriceGmd"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={centsToGmd(product.minPriceCents)}
                  placeholder="Leave empty for a fixed price"
                />
                <p className="admin-muted whatsapp-connect__hint">
                  The lowest you&apos;ll accept when customers bargain. Clear it
                  to make the price fixed.
                </p>
              </div>
              <div>
                <label className="label" htmlFor={field('sku')}>
                  SKU
                </label>
                <input
                  className="input"
                  id={field('sku')}
                  name="sku"
                  defaultValue={product.sku ?? ''}
                />
              </div>
              <div>
                <label className="label" htmlFor={field('category')}>
                  Category
                </label>
                <select
                  className="input"
                  id={field('category')}
                  name="categoryId"
                  defaultValue={product.categoryId ?? ''}
                >
                  <option value="">None</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor={field('min-stock')}>
                  Min stock alert
                </label>
                <input
                  className="input"
                  id={field('min-stock')}
                  name="minStock"
                  type="number"
                  min="0"
                  defaultValue={product.minStock}
                />
              </div>
              <div className="admin-form-grid__full">
                <label className="label" htmlFor={field('description')}>
                  Description
                </label>
                <textarea
                  className="input"
                  id={field('description')}
                  name="description"
                  rows={3}
                  defaultValue={product.description ?? ''}
                />
              </div>
              <label className="admin-form-grid__full product-edit__toggle">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={product.active}
                />
                Published: customers can find and order it
              </label>
              <p className="admin-muted admin-form-grid__full whatsapp-connect__hint">
                Stock levels are changed on the Inventory page.
              </p>

              {state.error !== null && (
                <p
                  className="admin-modal__error admin-form-grid__full"
                  role="alert"
                >
                  {state.error}
                </p>
              )}

              <div className="admin-modal__actions admin-form-grid__full">
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setOpen(false)}
                  disabled={pending}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="products-toolbar__add"
                  disabled={pending}
                >
                  {pending ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
