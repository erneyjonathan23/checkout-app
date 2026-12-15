import { summaryState, transaction } from '../../test/fixtures';
import { initialCheckoutState } from './checkoutSlice';
import { makePersistentStore } from './index';
import { loadCheckout, saveCheckout, STORAGE_KEY } from './persistence';

describe('saveCheckout', () => {
  it('never stores the card token or the terms', () => {
    saveCheckout(summaryState(), localStorage);
    const saved = localStorage.getItem(STORAGE_KEY) ?? '';
    expect(saved).not.toContain('tok_test');
    expect(saved).not.toContain('"acc"');
    expect(JSON.parse(saved)).toMatchObject({ step: 'summary', quantity: 1 });
  });

  it('keeps working when the storage is full', () => {
    const full = {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    } as unknown as Storage;
    expect(() => saveCheckout(summaryState(), full)).not.toThrow();
  });
});

describe('loadCheckout', () => {
  const save = (value: unknown) =>
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));

  it('returns nothing when there is no valid progress', () => {
    expect(loadCheckout(localStorage)).toBeUndefined();
    localStorage.setItem(STORAGE_KEY, '{not json');
    expect(loadCheckout(localStorage)).toBeUndefined();
    save({ step: 'hacking' });
    expect(loadCheckout(localStorage)).toBeUndefined();
    save({ step: 'result', productId: 'p' });
    expect(loadCheckout(localStorage)).toBeUndefined();
    save({ step: 'details' });
    expect(loadCheckout(localStorage)).toBeUndefined();
  });

  it('resumes the product page and the details', () => {
    save({ step: 'product' });
    expect(loadCheckout(localStorage)).toEqual(initialCheckoutState);
    save({ step: 'details', productId: 'p', quantity: 2 });
    expect(loadCheckout(localStorage)).toMatchObject({
      step: 'details',
      quantity: 2,
      card: null,
    });
  });

  it('sends the summary back to type the card again', () => {
    saveCheckout(summaryState(), localStorage);
    expect(loadCheckout(localStorage)).toMatchObject({
      step: 'details',
      card: null,
      acceptance: null,
      notice: 'Por tu seguridad, escribe de nuevo los datos de la tarjeta.',
    });
  });

  it('resumes a pending payment on the result screen', () => {
    saveCheckout(
      summaryState({ step: 'result', transaction: transaction() }),
      localStorage,
    );
    expect(loadCheckout(localStorage)).toMatchObject({
      step: 'result',
      transaction: { status: 'PENDING' },
    });
  });
});

describe('makePersistentStore', () => {
  it('starts from the saved progress and saves every change', () => {
    saveCheckout(summaryState({ step: 'details' }), localStorage);
    const store = makePersistentStore(localStorage);
    expect(store.getState().checkout.step).toBe('details');

    store.dispatch({ type: 'checkout/closeCheckout' });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').step).toBe(
      'product',
    );

    // Product changes do not rewrite the checkout progress.
    const setItem = jest.spyOn(Storage.prototype, 'setItem');
    store.dispatch({ type: 'products/fetch/pending' });
    expect(setItem).not.toHaveBeenCalled();
  });
});
