'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { createProduct } from '@/lib/actions/products';
import type { Category } from '@/lib/types';

type Props = {
  businessId: string;
  categories: Category[];
};

export function AddProductModal({ businessId, categories }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const create = createProduct.bind(null, businessId);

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

  function onSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      try {
        await create(formData);
        setOpen(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not create product.');
      }
    });
  }

  return (
    <>
      <button
        type="button"
        className="products-toolbar__add"
        onClick={() => setOpen(true)}
      >
        Add product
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
                Add product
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

            <form action={onSubmit} className="admin-modal__body admin-form-grid">
              <div>
                <label className="label" htmlFor="product-name">
                  Name
                </label>
                <input
                  ref={firstFieldRef}
                  className="input"
                  id="product-name"
                  name="name"
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="product-price">
                  First price (GMD)
                </label>
                <input
                  className="input"
                  id="product-price"
                  name="priceGmd"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="product-min-price">
                  Last price (GMD, optional)
                </label>
                <input
                  className="input"
                  id="product-min-price"
                  name="minPriceGmd"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Leave empty for a fixed price"
                />
                <p className="admin-muted whatsapp-connect__hint">
                  The lowest you&apos;ll accept. Your AI assistant can bargain
                  down to it but never below, and never tells customers.
                </p>
              </div>
              <div>
                <label className="label" htmlFor="product-sku">
                  SKU
                </label>
                <input className="input" id="product-sku" name="sku" />
              </div>
              <div>
                <label className="label" htmlFor="product-category">
                  Category
                </label>
                <select className="input" id="product-category" name="categoryId">
                  <option value="">None</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="admin-form-grid__full">
                <label className="label" htmlFor="product-description">
                  Description
                </label>
                <textarea
                  className="input"
                  id="product-description"
                  name="description"
                  rows={3}
                />
              </div>
              <div>
                <label className="label" htmlFor="product-stock">
                  Initial stock
                </label>
                <input
                  className="input"
                  id="product-stock"
                  name="initialAvailable"
                  type="number"
                  min="0"
                  defaultValue="0"
                />
              </div>
              <div>
                <label className="label" htmlFor="product-min-stock">
                  Min stock alert
                </label>
                <input
                  className="input"
                  id="product-min-stock"
                  name="minStock"
                  type="number"
                  min="0"
                  defaultValue="0"
                />
              </div>

              {error !== null && (
                <p className="admin-modal__error admin-form-grid__full" role="alert">
                  {error}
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
                <button type="submit" className="products-toolbar__add" disabled={pending}>
                  {pending ? 'Saving…' : 'Add product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
