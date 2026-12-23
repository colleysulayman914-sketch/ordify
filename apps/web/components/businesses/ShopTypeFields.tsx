'use client';

import { useId, useState } from 'react';
import {
  BUSINESS_CATEGORY_GROUPS,
  isServiceCategory,
} from '@/lib/business-categories';

type Offering = { sellsProducts: boolean; offersServices: boolean };

/**
 * The kind of shop, and whether it sells products, offers services or both.
 * For a new shop the boxes follow the category until the owner changes them;
 * an existing shop only gains what its new category usually offers.
 */
export function ShopTypeFields({
  category: savedCategory = '',
  offering: savedOffering,
}: {
  category?: string;
  offering?: Offering;
}) {
  const id = useId();
  const [category, setCategory] = useState(savedCategory);
  const [chosen, setChosen] = useState(savedOffering !== undefined);
  const [offering, setOffering] = useState<Offering>(
    savedOffering ?? { sellsProducts: false, offersServices: false },
  );

  function changeCategory(next: string) {
    const services = isServiceCategory(next);
    setCategory(next);
    setOffering((current) => ({
      sellsProducts: (chosen && current.sellsProducts) || !services,
      offersServices: (chosen && current.offersServices) || services,
    }));
  }

  function choose(change: Partial<Offering>) {
    setChosen(true);
    setOffering((current) => ({ ...current, ...change }));
  }

  return (
    <>
      <div>
        <label className="label" htmlFor={`${id}-category`}>
          What kind of business is it?
        </label>
        <select
          className="input"
          id={`${id}-category`}
          name="category"
          required
          value={category}
          onChange={(event) => changeCategory(event.target.value)}
        >
          <option value="" disabled>
            Choose a category
          </option>
          {BUSINESS_CATEGORY_GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <fieldset className="shop-offering">
        <legend className="label">What do you offer? Tick both if you do both.</legend>
        <label className="shop-offering__option">
          <input
            type="checkbox"
            name="sellsProducts"
            checked={offering.sellsProducts}
            onChange={(event) => choose({ sellsProducts: event.target.checked })}
          />
          <span>
            <strong>Products</strong>
            <span className="admin-muted">
              Things customers buy, with prices and stock
            </span>
          </span>
        </label>
        <label className="shop-offering__option">
          <input
            type="checkbox"
            name="offersServices"
            checked={offering.offersServices}
            onChange={(event) =>
              choose({ offersServices: event.target.checked })
            }
          />
          <span>
            <strong>Services</strong>
            <span className="admin-muted">
              Things customers book, like a haircut or a consultation
            </span>
          </span>
        </label>
      </fieldset>
    </>
  );
}
