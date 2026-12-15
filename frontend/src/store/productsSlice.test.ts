import { PRODUCT } from '../../test/fixtures';
import { backendApi } from '../api/backend';
import { makeStore } from './index';
import { fetchProducts } from './productsSlice';
import { selectSelectedProduct, selectSummary } from './selectors';

jest.mock('../api/backend');
const api = jest.mocked(backendApi);

describe('products', () => {
  it('loads the products', async () => {
    api.getProducts.mockResolvedValue([PRODUCT]);
    const store = makeStore();
    const pending = store.dispatch(fetchProducts());
    expect(store.getState().products.status).toBe('loading');
    await pending;
    expect(store.getState().products).toEqual({
      items: [PRODUCT],
      status: 'ready',
      error: null,
    });
  });

  it('keeps the error to show it with a retry button', async () => {
    api.getProducts.mockRejectedValue(new Error('No pudimos conectarnos'));
    const store = makeStore();
    await store.dispatch(fetchProducts());
    expect(store.getState().products).toMatchObject({
      status: 'failed',
      error: 'No pudimos conectarnos',
    });
  });

  it('uses a default message when the error has none', async () => {
    api.getProducts.mockRejectedValue({});
    const store = makeStore();
    await store.dispatch(fetchProducts());
    expect(store.getState().products.error).toBe('No pudimos cargar la tienda');
  });
});

describe('selectors', () => {
  it('find the product and build the summary once ready', async () => {
    api.getProducts.mockResolvedValue([PRODUCT]);
    const store = makeStore();
    expect(selectSelectedProduct(store.getState())).toBeNull();
    expect(selectSummary(store.getState())).toBeNull();

    await store.dispatch(fetchProducts());
    store.dispatch({
      type: 'checkout/openCheckout',
      payload: { productId: PRODUCT.id, quantity: 2 },
    });
    expect(selectSelectedProduct(store.getState())).toEqual(PRODUCT);
    expect(selectSummary(store.getState())).toBeNull();
  });
});
