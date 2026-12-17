import { useEffect, useState } from 'react';
import { formatCop } from '../domain/money';
import { editDetails, loadAcceptance, pay } from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { selectSelectedProduct, selectSummary } from '../store/selectors';
import { CardBrandLogo } from './CardBrandLogo';
import { CheckoutSteps } from './CheckoutSteps';
import { TopBar } from './TopBar';

/**
 * Step 3, as a Material "backdrop": the product stays on the back layer and
 * the summary slides up on the front layer with the pay button.
 */
export function SummaryBackdrop() {
  const dispatch = useAppDispatch();
  const checkout = useAppSelector((state) => state.checkout);
  const product = useAppSelector(selectSelectedProduct);
  const summary = useAppSelector(selectSummary);
  const [accepted, setAccepted] = useState(false);
  const { acceptance, card, status, error } = checkout;
  const paying = status === 'loading';

  useEffect(() => {
    // Terms tokens are single use: ask for new ones for every attempt.
    if (!acceptance) void dispatch(loadAcceptance());
  }, [acceptance, dispatch]);

  if (!product || !summary || !card) return null;

  return (
    <div className="backdrop">
      <TopBar />
      <CheckoutSteps current="Resumen" />
      <section className="backdrop__back" aria-label="Producto">
        <img src={product.imageUrl} alt="" width={96} height={72} />
        <div>
          <p className="backdrop__product">{product.name}</p>
          <p className="backdrop__meta">
            {checkout.quantity} × {formatCop(product.priceInCents)}
          </p>
        </div>
      </section>

      <section
        className="backdrop__front"
        role="dialog"
        aria-modal="true"
        aria-labelledby="summary-title"
      >
        <h2 id="summary-title">Resumen del pago</h2>
        <dl className="summary">
          <div>
            <dt>Producto</dt>
            <dd>{formatCop(summary.productInCents)}</dd>
          </div>
          <div>
            <dt>Tarifa base</dt>
            <dd>{formatCop(summary.baseFeeInCents)}</dd>
          </div>
          <div>
            <dt>Envío</dt>
            <dd>{formatCop(summary.deliveryFeeInCents)}</dd>
          </div>
          <div className="summary__total">
            <dt>Total</dt>
            <dd>{formatCop(summary.totalInCents)}</dd>
          </div>
        </dl>

        <p className="summary__card">
          <CardBrandLogo brand={card.brand} />
          <span>•••• {card.lastFour}</span>
          <span className="summary__installments">
            {checkout.installments === 1
              ? '1 cuota'
              : `${checkout.installments} cuotas`}
          </span>
        </p>
        <p className="summary__delivery">
          Envío a {checkout.delivery.addressLine}, {checkout.delivery.city}
        </p>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={accepted}
            disabled={!acceptance}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <span>
            Acepto los{' '}
            <a href={acceptance?.termsUrl} target="_blank" rel="noreferrer">
              términos y condiciones
            </a>{' '}
            y autorizo el{' '}
            <a
              href={acceptance?.personalDataAuthUrl}
              target="_blank"
              rel="noreferrer"
            >
              tratamiento de mis datos
            </a>
            .
          </span>
        </label>

        {error && (
          <p className="notice notice--error" role="alert">
            {error}
          </p>
        )}

        <button
          type="button"
          className="button button--primary"
          disabled={!accepted || !acceptance || paying}
          onClick={() => void dispatch(pay())}
        >
          {paying ? 'Pagando…' : `Pagar ${formatCop(summary.totalInCents)}`}
        </button>
        <button
          type="button"
          className="button button--ghost"
          disabled={paying}
          onClick={() => dispatch(editDetails())}
        >
          Cambiar datos
        </button>
      </section>
    </div>
  );
}
