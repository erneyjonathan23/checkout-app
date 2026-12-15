import { createSelector } from '@reduxjs/toolkit';
import { summarize } from '../domain/checkout';
import type { RootState } from './index';

export const selectSelectedProduct = (state: RootState) =>
  state.products.items.find((p) => p.id === state.checkout.productId) ?? null;

/** Memoized: a new object only when the product, quantity or fees change. */
export const selectSummary = createSelector(
  [
    selectSelectedProduct,
    (state: RootState) => state.checkout.quantity,
    (state: RootState) => state.checkout.fees,
  ],
  (product, quantity, fees) =>
    product && fees ? summarize(product.priceInCents, quantity, fees) : null,
);
