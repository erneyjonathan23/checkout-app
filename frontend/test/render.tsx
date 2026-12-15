import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import type { Product } from '../src/api/types';
import type { CheckoutState } from '../src/store/checkoutSlice';
import { makeStore } from '../src/store';

/** Renders with a real store, optionally starting at a checkout state. */
export const renderWithStore = (
  ui: ReactElement,
  { checkout, products = [] }: { checkout?: CheckoutState; products?: Product[] } = {},
) => {
  const store = makeStore(checkout);
  if (products.length) {
    store.dispatch({ type: 'products/fetch/fulfilled', payload: products });
  }
  return { store, ...render(<Provider store={store}>{ui}</Provider>) };
};
