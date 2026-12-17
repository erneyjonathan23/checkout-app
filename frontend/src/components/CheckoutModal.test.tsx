import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CUSTOMER,
  DELIVERY,
  FEES,
  PRODUCT,
  VALID_CARD,
} from '../../test/fixtures';
import { renderWithStore } from '../../test/render';
import { backendApi } from '../api/backend';
import { CardRejectedError, tokenizeCard } from '../api/cardTokenizer';
import { ApiError } from '../api/http';
import { initialCheckoutState } from '../store/checkoutSlice';
import { CheckoutModal } from './CheckoutModal';

jest.mock('../api/backend');
// Real CardRejectedError, mocked network call.
jest.mock('../api/cardTokenizer', () => ({
  ...jest.requireActual('../api/cardTokenizer'),
  tokenizeCard: jest.fn(),
}));
const api = jest.mocked(backendApi);
const tokenize = jest.mocked(tokenizeCard);

const NOW = () => new Date('2026-12-15T12:00:00');
const detailsState = {
  ...initialCheckoutState,
  step: 'details' as const,
  productId: PRODUCT.id,
};

const fillForm = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText('Número de la tarjeta'), VALID_CARD.number);
  await user.type(screen.getByLabelText('Nombre en la tarjeta'), VALID_CARD.holder);
  await user.type(screen.getByLabelText('Vence (MM/AA)'), '0829');
  await user.type(screen.getByLabelText('CVC'), '1a23');
  await user.selectOptions(screen.getByLabelText('Cuotas'), '3');
  await user.type(screen.getByLabelText('Nombre completo'), CUSTOMER.fullName);
  await user.type(screen.getByLabelText('Correo'), CUSTOMER.email);
  await user.type(screen.getByLabelText('Celular'), CUSTOMER.phoneNumber);
  await user.type(screen.getByLabelText('Dirección'), DELIVERY.addressLine);
  await user.type(screen.getByLabelText('Ciudad'), DELIVERY.city);
  await user.type(screen.getByLabelText('Departamento'), DELIVERY.region);
};

describe('CheckoutModal', () => {
  it('formats the card, shows its brand and goes to the summary', async () => {
    tokenize.mockResolvedValue('tok_1');
    api.getFees.mockResolvedValue(FEES);
    const user = userEvent.setup();
    const { store } = renderWithStore(<CheckoutModal now={NOW} />, {
      checkout: detailsState,
    });

    expect(screen.getByLabelText('Número de la tarjeta')).toHaveFocus();
    await fillForm(user);
    expect(screen.getByLabelText('Número de la tarjeta')).toHaveValue(
      '4242 4242 4242 4242',
    );
    expect(screen.getByRole('img', { name: 'Visa' })).toBeInTheDocument();
    expect(screen.getByLabelText('Vence (MM/AA)')).toHaveValue('08/29');
    expect(screen.getByLabelText('CVC')).toHaveValue('123');

    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(tokenize).toHaveBeenCalledWith({
      number: '4242 4242 4242 4242',
      holder: 'Ana Pérez',
      expiry: '08/29',
      cvc: '123',
    });
    expect(store.getState().checkout).toMatchObject({
      step: 'summary',
      installments: 3,
      customer: CUSTOMER,
    });
  });

  it('shows a Mastercard logo', async () => {
    const user = userEvent.setup();
    renderWithStore(<CheckoutModal />, { checkout: detailsState });
    await user.type(screen.getByLabelText('Número de la tarjeta'), '5105');
    expect(screen.getByRole('img', { name: 'Mastercard' })).toBeInTheDocument();
  });

  it('shows every error and does not send invalid data', async () => {
    const user = userEvent.setup();
    renderWithStore(<CheckoutModal now={NOW} />, { checkout: detailsState });

    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getAllByRole('alert')).toHaveLength(10);
    expect(screen.getByLabelText('Número de la tarjeta')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(tokenize).not.toHaveBeenCalled();
  });

  it('shows the API error and the notice after a refresh', async () => {
    tokenize.mockRejectedValue(new ApiError(422, 'No pudimos validar la tarjeta.'));
    api.getFees.mockResolvedValue(FEES);
    const user = userEvent.setup();
    renderWithStore(<CheckoutModal now={NOW} />, {
      checkout: {
        ...detailsState,
        notice: 'Por tu seguridad, escribe de nuevo los datos de la tarjeta.',
      },
    });
    expect(screen.getByRole('status')).toHaveTextContent('Por tu seguridad');

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('No pudimos validar la tarjeta.')).toBeInTheDocument();
  });

  it('shows under the field what the provider refused', async () => {
    tokenize.mockRejectedValue(
      new CardRejectedError({ holder: 'Nombre demasiado corto' }),
    );
    api.getFees.mockResolvedValue(FEES);
    const user = userEvent.setup();
    renderWithStore(<CheckoutModal now={NOW} />, { checkout: detailsState });

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(
      await screen.findByText('Nombre demasiado corto'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre en la tarjeta')).toHaveAccessibleDescription(
      'Nombre demasiado corto',
    );
    expect(
      screen.getByText('Revisa los datos marcados de la tarjeta.'),
    ).toHaveAttribute('role', 'alert');
  });

  it('closes with the button or Escape', async () => {
    const user = userEvent.setup();
    const { store } = renderWithStore(<CheckoutModal />, { checkout: detailsState });
    await user.keyboard('{Escape}');
    expect(store.getState().checkout.step).toBe('product');

    const second = renderWithStore(<CheckoutModal />, { checkout: detailsState });
    await user.click(second.getAllByRole('button', { name: 'Cerrar' })[1]);
    expect(second.store.getState().checkout.step).toBe('product');
  });

  it('disables the button while validating the card', () => {
    renderWithStore(<CheckoutModal />, {
      checkout: { ...detailsState, status: 'loading' },
    });
    expect(screen.getByRole('button', { name: 'Validando…' })).toBeDisabled();
  });
});
