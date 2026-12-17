import {
  ACCEPTANCE,
  CUSTOMER,
  DELIVERY,
  FEES,
  PRODUCT,
  summaryState,
  transaction,
  VALID_CARD,
} from '../../test/fixtures';
import { backendApi } from '../api/backend';
import { CardRejectedError, tokenizeCard } from '../api/cardTokenizer';
import { ApiError } from '../api/http';
import {
  closeCheckout,
  editDetails,
  finish,
  initialCheckoutState,
  loadAcceptance,
  openCheckout,
  pay,
  refreshTransaction,
  submitDetails,
} from './checkoutSlice';
import { makeStore } from './index';

jest.mock('../api/backend');
// Real CardRejectedError, mocked network call.
jest.mock('../api/cardTokenizer', () => ({
  ...jest.requireActual('../api/cardTokenizer'),
  tokenizeCard: jest.fn(),
}));

const api = jest.mocked(backendApi);
const tokenize = jest.mocked(tokenizeCard);

const details = {
  card: VALID_CARD,
  customer: CUSTOMER,
  delivery: DELIVERY,
  installments: 3,
};

describe('checkout reducers', () => {
  it('opens, edits, closes and finishes the checkout', () => {
    const store = makeStore(summaryState({ error: 'x', notice: 'y' }));
    store.dispatch(openCheckout({ productId: PRODUCT.id, quantity: 2 }));
    expect(store.getState().checkout).toMatchObject({
      step: 'details',
      quantity: 2,
      transaction: null,
      error: null,
    });

    store.dispatch(editDetails());
    expect(store.getState().checkout).toMatchObject({ step: 'details', card: null });

    store.dispatch(closeCheckout());
    expect(store.getState().checkout).toMatchObject({ step: 'product', notice: null });

    store.dispatch(finish());
    expect(store.getState().checkout).toEqual(initialCheckoutState);
  });
});

describe('submitDetails', () => {
  it('tokenizes the card, loads the fees and goes to the summary', async () => {
    tokenize.mockResolvedValue('tok_1');
    api.getFees.mockResolvedValue(FEES);
    const store = makeStore({ ...initialCheckoutState, step: 'details', notice: 'n' });

    await store.dispatch(submitDetails(details));

    expect(store.getState().checkout).toMatchObject({
      step: 'summary',
      status: 'idle',
      card: { token: 'tok_1', brand: 'VISA', lastFour: '4242', holder: 'Ana Pérez' },
      fees: FEES,
      customer: CUSTOMER,
      installments: 3,
      notice: null,
    });
  });

  it('stays in the details with the error message', async () => {
    tokenize.mockRejectedValue(new ApiError(422, 'Tarjeta inválida'));
    api.getFees.mockResolvedValue(FEES);
    const store = makeStore({ ...initialCheckoutState, step: 'details' });

    await store.dispatch(submitDetails(details));
    expect(store.getState().checkout).toMatchObject({
      step: 'details',
      error: 'Tarjeta inválida',
    });

    tokenize.mockRejectedValue(new Error('boom'));
    await store.dispatch(submitDetails(details));
    expect(store.getState().checkout.error).toBe(
      'Algo salió mal. Intenta de nuevo.',
    );
  });

  it('keeps the fields the provider refused, until the next try', async () => {
    tokenize.mockRejectedValueOnce(
      new CardRejectedError({ holder: 'Nombre corto' }),
    );
    api.getFees.mockResolvedValue(FEES);
    const store = makeStore({ ...initialCheckoutState, step: 'details' });

    await store.dispatch(submitDetails(details));
    expect(store.getState().checkout).toMatchObject({
      error: 'Revisa los datos marcados de la tarjeta.',
      cardErrors: { holder: 'Nombre corto' },
    });

    tokenize.mockResolvedValueOnce('tok_2');
    await store.dispatch(submitDetails(details));
    expect(store.getState().checkout.cardErrors).toEqual({});

    store.dispatch(editDetails());
    tokenize.mockRejectedValueOnce(new CardRejectedError({ cvc: 'CVC' }));
    await store.dispatch(submitDetails(details));
    store.dispatch(closeCheckout());
    expect(store.getState().checkout.cardErrors).toEqual({});
  });
});

describe('loadAcceptance', () => {
  it('stores the terms or the error', async () => {
    const store = makeStore(summaryState({ acceptance: null }));
    api.getAcceptanceTokens.mockResolvedValueOnce(ACCEPTANCE);
    await store.dispatch(loadAcceptance());
    expect(store.getState().checkout.acceptance).toEqual(ACCEPTANCE);

    api.getAcceptanceTokens.mockRejectedValueOnce(new Error('down'));
    await store.dispatch(loadAcceptance());
    expect(store.getState().checkout.error).toMatch('No pudimos cargar los términos');
  });
});

describe('pay', () => {
  it('creates the transaction and moves to the result', async () => {
    api.createTransaction.mockResolvedValue(transaction());
    const store = makeStore(summaryState({ quantity: 2, installments: 6 }));

    await store.dispatch(pay());

    expect(api.createTransaction).toHaveBeenCalledWith({
      productId: PRODUCT.id,
      quantity: 2,
      customer: { ...CUSTOMER, phoneNumber: '3001234567' },
      delivery: DELIVERY,
      payment: {
        cardToken: 'tok_test',
        installments: 6,
        acceptanceToken: 'acc',
        personalDataAuthToken: 'pda',
      },
    });
    expect(store.getState().checkout).toMatchObject({
      step: 'result',
      transaction: transaction(),
      card: null,
      acceptance: null,
      polls: 0,
    });
  });

  it('refuses to pay without the card or the terms', async () => {
    const store = makeStore(summaryState({ card: null }));
    await store.dispatch(pay());
    expect(api.createTransaction).not.toHaveBeenCalled();
    expect(store.getState().checkout.error).toBe('Faltan datos para pagar.');
  });

  it.each([
    [new ApiError(409, 'Conflict'), 'Ya no quedan suficientes unidades.'],
    [new ApiError(502, 'Proveedor caído'), 'Proveedor caído'],
    [new Error('boom'), 'No pudimos procesar el pago. Intenta de nuevo.'],
  ])('shows a clear message for %s and asks for new terms', async (error, message) => {
    api.createTransaction.mockRejectedValue(error);
    const store = makeStore(summaryState());

    await store.dispatch(pay());

    expect(store.getState().checkout).toMatchObject({
      step: 'summary',
      error: message,
      acceptance: null,
      status: 'idle',
    });
  });
});

describe('refreshTransaction', () => {
  it('updates the transaction and counts every poll', async () => {
    const store = makeStore(
      summaryState({ step: 'result', transaction: transaction() }),
    );
    api.getTransaction.mockResolvedValueOnce(transaction('APPROVED'));
    await store.dispatch(refreshTransaction());
    expect(api.getTransaction).toHaveBeenCalledWith(transaction().id);
    expect(store.getState().checkout).toMatchObject({
      transaction: { status: 'APPROVED' },
      polls: 1,
    });

    api.getTransaction.mockRejectedValueOnce(new Error('offline'));
    await store.dispatch(refreshTransaction());
    expect(store.getState().checkout.polls).toBe(2);
  });

  it('asks with an empty id when there is no transaction', async () => {
    api.getTransaction.mockRejectedValue(new Error('404'));
    await makeStore().dispatch(refreshTransaction());
    expect(api.getTransaction).toHaveBeenCalledWith('');
  });
});
