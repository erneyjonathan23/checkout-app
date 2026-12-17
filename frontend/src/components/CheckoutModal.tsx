import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  detectBrand,
  formatCardNumber,
  formatExpiry,
  validateCard,
  type CardErrors,
  type CardForm,
} from '../domain/card';
import {
  hasErrors,
  validateCustomer,
  validateDelivery,
  type CustomerForm,
  type DeliveryForm,
  type FormErrors,
} from '../domain/checkout';
import { closeCheckout, submitDetails } from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { CardBrandLogo } from './CardBrandLogo';
import { CheckoutSteps } from './CheckoutSteps';
import { Field } from './Field';

const emptyCard: CardForm = { number: '', holder: '', expiry: '', cvc: '' };

interface Errors {
  card: CardErrors;
  customer: FormErrors<CustomerForm>;
  delivery: FormErrors<DeliveryForm>;
}

const noErrors: Errors = { card: {}, customer: {}, delivery: {} };

/** Step 2: card and delivery data. The card lives only in this component. */
export function CheckoutModal({ now = () => new Date() }: { now?: () => Date }) {
  const dispatch = useAppDispatch();
  const checkout = useAppSelector((state) => state.checkout);
  const [card, setCard] = useState<CardForm>(emptyCard);
  const [customer, setCustomer] = useState(checkout.customer);
  const [delivery, setDelivery] = useState(checkout.delivery);
  const [installments, setInstallments] = useState(checkout.installments);
  const [errors, setErrors] = useState<Errors>(noErrors);
  const firstField = useRef<HTMLInputElement>(null);
  const loading = checkout.status === 'loading';
  // Our own checks, plus the fields the payment provider refused.
  const cardErrors = { ...checkout.cardErrors, ...errors.card };
  const brand = detectBrand(card.number);

  useEffect(() => {
    firstField.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dispatch(closeCheckout());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: Errors = {
      card: validateCard(card, now()),
      customer: validateCustomer(customer),
      delivery: validateDelivery(delivery),
    };
    setErrors(found);
    if (hasErrors(found.card) || hasErrors(found.customer) || hasErrors(found.delivery)) {
      return;
    }
    void dispatch(submitDetails({ card, customer, delivery, installments }));
  };

  return (
    <div className="overlay">
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-title"
      >
        <header className="modal__header">
          <h2 id="checkout-title">Datos de pago y envío</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Cerrar"
            onClick={() => dispatch(closeCheckout())}
          >
            ×
          </button>
        </header>
        <CheckoutSteps current="Datos" />

        <form className="modal__body" onSubmit={onSubmit} noValidate>
          {checkout.notice && (
            <p className="notice" role="status">
              {checkout.notice}
            </p>
          )}

          <fieldset>
            <legend>Tarjeta de crédito</legend>
            <Field
              ref={firstField}
              label="Número de la tarjeta"
              inputMode="numeric"
              autoComplete="cc-number"
              placeholder="0000 0000 0000 0000"
              value={card.number}
              error={cardErrors.number}
              adornment={<CardBrandLogo brand={brand} />}
              onChange={(e) =>
                setCard({ ...card, number: formatCardNumber(e.target.value) })
              }
            />
            <Field
              label="Nombre en la tarjeta"
              autoComplete="cc-name"
              value={card.holder}
              error={cardErrors.holder}
              onChange={(e) => setCard({ ...card, holder: e.target.value })}
            />
            <div className="row">
              <Field
                label="Vence (MM/AA)"
                inputMode="numeric"
                autoComplete="cc-exp"
                placeholder="MM/AA"
                value={card.expiry}
                error={cardErrors.expiry}
                onChange={(e) =>
                  setCard({ ...card, expiry: formatExpiry(e.target.value) })
                }
              />
              <Field
                label="CVC"
                inputMode="numeric"
                autoComplete="cc-csc"
                type="password"
                maxLength={3}
                value={card.cvc}
                error={cardErrors.cvc}
                onChange={(e) =>
                  setCard({ ...card, cvc: e.target.value.replace(/\D/g, '') })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="installments">Cuotas</label>
              <select
                id="installments"
                value={installments}
                onChange={(e) => setInstallments(Number(e.target.value))}
              >
                {[1, 2, 3, 6, 12, 24, 36].map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? '1 cuota' : `${n} cuotas`}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>

          <fieldset>
            <legend>Datos de entrega</legend>
            <Field
              label="Nombre completo"
              autoComplete="name"
              value={customer.fullName}
              error={errors.customer.fullName}
              onChange={(e) =>
                setCustomer({ ...customer, fullName: e.target.value })
              }
            />
            <Field
              label="Correo"
              type="email"
              autoComplete="email"
              value={customer.email}
              error={errors.customer.email}
              onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
            />
            <Field
              label="Celular"
              type="tel"
              autoComplete="tel"
              value={customer.phoneNumber}
              error={errors.customer.phoneNumber}
              onChange={(e) =>
                setCustomer({ ...customer, phoneNumber: e.target.value })
              }
            />
            <Field
              label="Dirección"
              autoComplete="street-address"
              value={delivery.addressLine}
              error={errors.delivery.addressLine}
              onChange={(e) =>
                setDelivery({ ...delivery, addressLine: e.target.value })
              }
            />
            <div className="row">
              <Field
                label="Ciudad"
                autoComplete="address-level2"
                value={delivery.city}
                error={errors.delivery.city}
                onChange={(e) => setDelivery({ ...delivery, city: e.target.value })}
              />
              <Field
                label="Departamento"
                autoComplete="address-level1"
                value={delivery.region}
                error={errors.delivery.region}
                onChange={(e) =>
                  setDelivery({ ...delivery, region: e.target.value })
                }
              />
            </div>
          </fieldset>

          {checkout.error && (
            <p className="notice notice--error" role="alert">
              {checkout.error}
            </p>
          )}

          <button
            type="submit"
            className="button button--primary"
            disabled={loading}
          >
            {loading ? 'Validando…' : 'Continuar'}
          </button>
        </form>
      </div>
    </div>
  );
}
