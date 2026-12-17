import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';
import { backendApi } from '../api/backend';
import { CardRejectedError, tokenizeCard } from '../api/cardTokenizer';
import { ApiError } from '../api/http';
import type { AcceptanceTokens, Transaction } from '../api/types';
import {
  detectBrand,
  lastFour,
  type CardBrand,
  type CardErrors,
  type CardForm,
} from '../domain/card';
import type { CustomerForm, DeliveryForm, Fees } from '../domain/checkout';

/** The 5 screens: product → details → summary → result → product. */
export type Step = 'product' | 'details' | 'summary' | 'result';

/** What is kept of the card: never the number or the CVC. */
export interface CardSummary {
  token: string;
  brand: CardBrand | null;
  lastFour: string;
  holder: string;
}

export interface CheckoutState {
  step: Step;
  productId: string | null;
  quantity: number;
  customer: CustomerForm;
  delivery: DeliveryForm;
  installments: number;
  /** Memory only: lost on refresh on purpose. */
  card: CardSummary | null;
  fees: Fees | null;
  /** Memory only and single use: asked again for every payment. */
  acceptance: AcceptanceTokens | null;
  transaction: Transaction | null;
  status: 'idle' | 'loading';
  error: string | null;
  /** Card fields the payment provider refused, shown under each field. */
  cardErrors: CardErrors;
  notice: string | null;
  polls: number;
}

export const emptyCustomer: CustomerForm = {
  fullName: '',
  email: '',
  phoneNumber: '',
};
export const emptyDelivery: DeliveryForm = {
  addressLine: '',
  city: '',
  region: '',
};

export const initialCheckoutState: CheckoutState = {
  step: 'product',
  productId: null,
  quantity: 1,
  customer: emptyCustomer,
  delivery: emptyDelivery,
  installments: 1,
  card: null,
  fees: null,
  acceptance: null,
  transaction: null,
  status: 'idle',
  error: null,
  cardErrors: {},
  notice: null,
  polls: 0,
};

export interface DetailsInput {
  card: CardForm;
  customer: CustomerForm;
  delivery: DeliveryForm;
  installments: number;
}

const messageOf = (error: unknown, fallback: string): string =>
  error instanceof ApiError ? error.message : fallback;

interface DetailsRejection {
  message: string;
  cardErrors?: CardErrors;
}

export const submitDetails = createAsyncThunk<
  Omit<DetailsInput, 'card'> & { card: CardSummary; fees: Fees },
  DetailsInput,
  { rejectValue: DetailsRejection }
>('checkout/submitDetails', async (input, { rejectWithValue }) => {
  try {
    const [token, fees] = await Promise.all([
      tokenizeCard(input.card),
      backendApi.getFees(),
    ]);
    const card: CardSummary = {
      token,
      brand: detectBrand(input.card.number),
      lastFour: lastFour(input.card.number),
      holder: input.card.holder.trim(),
    };
    return { ...input, card, fees };
  } catch (error) {
    return rejectWithValue({
      message: messageOf(error, 'Algo salió mal. Intenta de nuevo.'),
      cardErrors: error instanceof CardRejectedError ? error.fields : undefined,
    });
  }
});

export const loadAcceptance = createAsyncThunk(
  'checkout/loadAcceptance',
  async (_: void, { rejectWithValue }) => {
    try {
      return await backendApi.getAcceptanceTokens();
    } catch (error) {
      return rejectWithValue(
        messageOf(error, 'No pudimos cargar los términos. Intenta de nuevo.'),
      );
    }
  },
);

interface StateWithCheckout {
  checkout: CheckoutState;
}

export const pay = createAsyncThunk<
  Transaction,
  void,
  { state: StateWithCheckout; rejectValue: string }
>('checkout/pay', async (_, { getState, rejectWithValue }) => {
  const { checkout } = getState();
  if (!checkout.productId || !checkout.card || !checkout.acceptance) {
    return rejectWithValue('Faltan datos para pagar.');
  }
  try {
    return await backendApi.createTransaction({
      productId: checkout.productId,
      quantity: checkout.quantity,
      customer: {
        ...checkout.customer,
        phoneNumber: checkout.customer.phoneNumber.replace(/\s/g, ''),
      },
      delivery: checkout.delivery,
      payment: {
        cardToken: checkout.card.token,
        installments: checkout.installments,
        acceptanceToken: checkout.acceptance.acceptanceToken,
        personalDataAuthToken: checkout.acceptance.personalDataAuthToken,
      },
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      return rejectWithValue('Ya no quedan suficientes unidades.');
    }
    return rejectWithValue(
      messageOf(error, 'No pudimos procesar el pago. Intenta de nuevo.'),
    );
  }
});

export const refreshTransaction = createAsyncThunk<
  Transaction,
  void,
  { state: StateWithCheckout }
>('checkout/refreshTransaction', (_, { getState }) => {
  const id = getState().checkout.transaction?.id ?? '';
  return backendApi.getTransaction(id);
});

export const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    openCheckout: (
      state,
      action: PayloadAction<{ productId: string; quantity: number }>,
    ) => {
      state.step = 'details';
      state.productId = action.payload.productId;
      state.quantity = action.payload.quantity;
      state.transaction = null;
      state.error = null;
    },
    closeCheckout: (state) => {
      state.step = 'product';
      state.card = null;
      state.error = null;
      state.cardErrors = {};
      state.notice = null;
    },
    editDetails: (state) => {
      state.step = 'details';
      state.card = null;
      state.error = null;
    },
    finish: () => initialCheckoutState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(submitDetails.pending, (state) => {
        state.status = 'loading';
        state.error = null;
        state.cardErrors = {};
      })
      .addCase(submitDetails.fulfilled, (state, { payload }) => {
        state.status = 'idle';
        state.step = 'summary';
        state.card = payload.card;
        state.fees = payload.fees;
        state.customer = payload.customer;
        state.delivery = payload.delivery;
        state.installments = payload.installments;
        state.acceptance = null;
        state.notice = null;
      })
      .addCase(submitDetails.rejected, (state, action) => {
        state.status = 'idle';
        state.error =
          action.payload?.message ?? 'Algo salió mal. Intenta de nuevo.';
        state.cardErrors = action.payload?.cardErrors ?? {};
      })
      .addCase(loadAcceptance.fulfilled, (state, { payload }) => {
        state.acceptance = payload;
      })
      .addCase(loadAcceptance.rejected, (state, action) => {
        state.error = action.payload as string;
      })
      .addCase(pay.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(pay.fulfilled, (state, { payload }) => {
        state.status = 'idle';
        state.step = 'result';
        state.transaction = payload;
        state.card = null;
        state.acceptance = null;
        state.polls = 0;
      })
      .addCase(pay.rejected, (state, action) => {
        state.status = 'idle';
        state.error = action.payload ?? 'No pudimos procesar el pago.';
        state.acceptance = null;
      })
      .addCase(refreshTransaction.fulfilled, (state, { payload }) => {
        state.transaction = payload;
        state.polls += 1;
      })
      .addCase(refreshTransaction.rejected, (state) => {
        state.polls += 1;
      });
  },
});

export const { openCheckout, closeCheckout, editDetails, finish } =
  checkoutSlice.actions;
