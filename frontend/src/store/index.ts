import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { checkoutSlice, type CheckoutState } from './checkoutSlice';
import { loadCheckout, saveCheckout } from './persistence';
import { productsSlice } from './productsSlice';

const rootReducer = combineReducers({
  products: productsSlice.reducer,
  checkout: checkoutSlice.reducer,
});

export type RootState = ReturnType<typeof rootReducer>;

export const makeStore = (checkout?: CheckoutState) =>
  configureStore({
    reducer: rootReducer,
    preloadedState: checkout ? { checkout } : undefined,
  });

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore['dispatch'];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

/** Store that resumes from and saves to the given storage. */
export const makePersistentStore = (storage: Storage): AppStore => {
  const store = makeStore(loadCheckout(storage));
  let last = store.getState().checkout;
  store.subscribe(() => {
    const { checkout } = store.getState();
    if (checkout !== last) {
      last = checkout;
      saveCheckout(checkout, storage);
    }
  });
  return store;
};
