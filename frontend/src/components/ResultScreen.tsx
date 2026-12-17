import { useEffect } from 'react';
import type { TransactionStatus } from '../api/types';
import { config } from '../runtimeConfig';
import { formatCop } from '../domain/money';
import { finish, refreshTransaction } from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { fetchProducts } from '../store/productsSlice';
import { CheckoutSteps } from './CheckoutSteps';

const MESSAGES: Record<TransactionStatus, { title: string; text: string }> = {
  PENDING: {
    title: 'Procesando tu pago',
    text: 'Esto toma unos segundos. No cierres esta página.',
  },
  APPROVED: {
    title: '¡Pago aprobado!',
    text: 'Tu pedido quedó listo para el envío.',
  },
  DECLINED: {
    title: 'Pago rechazado',
    text: 'Tu banco no aprobó el pago. No se hizo ningún cobro.',
  },
  VOIDED: {
    title: 'Pago anulado',
    text: 'El pago se anuló. No se hizo ningún cobro.',
  },
  ERROR: {
    title: 'No pudimos procesar el pago',
    text: 'Hubo un problema con el medio de pago. Intenta de nuevo.',
  },
};

/** Step 4: final status. Polls the API while the payment is PENDING. */
export function ResultScreen() {
  const dispatch = useAppDispatch();
  const { transaction, polls } = useAppSelector((state) => state.checkout);
  const status = transaction?.status;
  const waiting = status === 'PENDING' && polls < config.maxPolls;

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(
      () => void dispatch(refreshTransaction()),
      config.pollIntervalMs,
    );
    return () => clearTimeout(timer);
  }, [waiting, polls, dispatch]);

  if (!transaction || !status) return null;
  const message = MESSAGES[status];
  const stillPending = status === 'PENDING' && !waiting;

  const backToStore = () => {
    dispatch(finish());
    void dispatch(fetchProducts());
  };

  return (
    <main className="page result" aria-live="polite">
      <CheckoutSteps current="Resultado" />
      <div className={`result__icon result__icon--${status.toLowerCase()}`} aria-hidden="true" />
      <h1>{message.title}</h1>
      <p>
        {stillPending
          ? 'Tu banco aún no responde. Te avisaremos por correo cuando termine.'
          : message.text}
      </p>
      <dl className="summary">
        <div>
          <dt>Referencia</dt>
          <dd className="result__reference">{transaction.reference}</dd>
        </div>
        <div className="summary__total">
          <dt>Total</dt>
          <dd>{formatCop(transaction.amounts.totalInCents)}</dd>
        </div>
      </dl>
      {(status !== 'PENDING' || stillPending) && (
        <button
          type="button"
          className="button button--primary"
          onClick={backToStore}
        >
          Volver a la tienda
        </button>
      )}
    </main>
  );
}
