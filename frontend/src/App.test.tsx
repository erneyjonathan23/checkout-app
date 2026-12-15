import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import {
  ACCEPTANCE,
  CUSTOMER,
  DELIVERY,
  FEES,
  PRODUCT,
  transaction,
  VALID_CARD,
} from '../test/fixtures';
import { backendApi } from './api/backend';
import { tokenizeCard } from './api/cardTokenizer';
import App from './App';
import { makePersistentStore } from './store';

jest.mock('./api/backend');
jest.mock('./api/cardTokenizer');
const api = jest.mocked(backendApi);
const tokenize = jest.mocked(tokenizeCard);

const renderApp = () =>
  render(
    <Provider store={makePersistentStore(localStorage)}>
      <App />
    </Provider>,
  );

describe('App: the 5 steps', () => {
  beforeEach(() => {
    api.getProducts
      .mockResolvedValueOnce([PRODUCT])
      .mockResolvedValue([{ ...PRODUCT, stock: 2 }]);
    api.getFees.mockResolvedValue(FEES);
    api.getAcceptanceTokens.mockResolvedValue(ACCEPTANCE);
    api.createTransaction.mockResolvedValue(transaction('PENDING'));
    api.getTransaction.mockResolvedValue(transaction('APPROVED'));
    tokenize.mockResolvedValue('tok_1');
  });

  it('buys a product and comes back with the stock updated', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-15T12:00:00'), advanceTimers: true });
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    renderApp();

    // 1. Product page
    await user.click(await screen.findByRole('button', { name: /pagar con tarjeta/i }));

    // 2. Card and delivery
    const dialog = screen.getByRole('dialog', { name: 'Datos de pago y envío' });
    const type = (label: string, text: string) =>
      user.type(within(dialog).getByLabelText(label), text);
    await type('Número de la tarjeta', VALID_CARD.number);
    await type('Nombre en la tarjeta', VALID_CARD.holder);
    await type('Vence (MM/AA)', '0829');
    await type('CVC', VALID_CARD.cvc);
    await type('Nombre completo', CUSTOMER.fullName);
    await type('Correo', CUSTOMER.email);
    await type('Celular', CUSTOMER.phoneNumber);
    await type('Dirección', DELIVERY.addressLine);
    await type('Ciudad', DELIVERY.city);
    await type('Departamento', DELIVERY.region);
    await user.click(within(dialog).getByRole('button', { name: 'Continuar' }));

    // 3. Summary
    await user.click(await screen.findByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /^Pagar/ }));

    // 4. Result
    expect(await screen.findByText('¡Pago aprobado!')).toBeInTheDocument();
    expect(localStorage.getItem('checkout-progress-v1')).not.toContain('tok_1');

    // 5. Back to the product page with the new stock
    await user.click(screen.getByRole('button', { name: 'Volver a la tienda' }));
    expect(await screen.findByText('2 disponibles')).toBeInTheDocument();
    jest.useRealTimers();
  });

  it('resumes the payment result after a refresh', async () => {
    localStorage.setItem(
      'checkout-progress-v1',
      JSON.stringify({ step: 'result', productId: PRODUCT.id, transaction: transaction() }),
    );
    renderApp();
    expect(await screen.findByText('¡Pago aprobado!')).toBeInTheDocument();
  });
});
