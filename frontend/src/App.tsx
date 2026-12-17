import { useEffect } from 'react';
import { CheckoutModal } from './components/CheckoutModal';
import { ProductPage } from './components/ProductPage';
import { ResultScreen } from './components/ResultScreen';
import { SummaryBackdrop } from './components/SummaryBackdrop';
import { TopBar } from './components/TopBar';
import { useAppDispatch, useAppSelector } from './store';
import { fetchProducts } from './store/productsSlice';

/** product → details (modal) → summary (backdrop) → result → product. */
export default function App() {
  const dispatch = useAppDispatch();
  const step = useAppSelector((state) => state.checkout.step);

  useEffect(() => {
    void dispatch(fetchProducts());
  }, [dispatch]);

  if (step === 'result') {
    return (
      <>
        <TopBar />
        <ResultScreen />
      </>
    );
  }
  // Behind an open modal, the page must not be reachable by keyboard or
  // screen readers.
  const overlayOpen = step === 'details' || step === 'summary';
  return (
    <>
      <div inert={overlayOpen} aria-hidden={overlayOpen || undefined}>
        <TopBar />
        <ProductPage />
      </div>
      {step === 'details' && <CheckoutModal />}
      {step === 'summary' && <SummaryBackdrop />}
    </>
  );
}
