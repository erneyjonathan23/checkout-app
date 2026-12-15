import {
  initialCheckoutState,
  type CheckoutState,
  type Step,
} from './checkoutSlice';

export const STORAGE_KEY = 'checkout-progress-v1';

const STEPS: readonly Step[] = ['product', 'details', 'summary', 'result'];

/** Only this survives a refresh. Never the card token or the terms tokens. */
type Saved = Pick<
  CheckoutState,
  | 'step'
  | 'productId'
  | 'quantity'
  | 'customer'
  | 'delivery'
  | 'installments'
  | 'fees'
  | 'transaction'
>;

export const saveCheckout = (state: CheckoutState, storage: Storage): void => {
  const saved: Saved = {
    step: state.step,
    productId: state.productId,
    quantity: state.quantity,
    customer: state.customer,
    delivery: state.delivery,
    installments: state.installments,
    fees: state.fees,
    transaction: state.transaction,
  };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Storage full or blocked: the app still works, just without resume.
  }
};

/**
 * Restores the progress after a refresh. In the summary the card token is
 * gone (it is never stored), so the customer goes back to type the card.
 */
export const loadCheckout = (storage: Storage): CheckoutState | undefined => {
  let saved: Partial<Saved>;
  try {
    saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null') as Saved;
  } catch {
    return undefined;
  }
  if (!saved || !STEPS.includes(saved.step as Step)) return undefined;

  const state: CheckoutState = { ...initialCheckoutState, ...saved };
  if (state.step === 'result' && !state.transaction) return undefined;
  if (state.step !== 'product' && !state.productId) return undefined;
  if (state.step === 'summary') {
    state.step = 'details';
    state.notice = 'Por tu seguridad, escribe de nuevo los datos de la tarjeta.';
  }
  return state;
};
