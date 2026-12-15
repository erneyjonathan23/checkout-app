import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ACCEPTANCE,
  PRODUCT,
  summaryState,
  transaction,
} from '../../test/fixtures';
import { renderWithStore } from '../../test/render';
import { backendApi } from '../api/backend';
import { SummaryBackdrop } from './SummaryBackdrop';

jest.mock('../api/backend');
const api = jest.mocked(backendApi);

describe('SummaryBackdrop', () => {
  it('shows the amounts, the card and the delivery', () => {
    renderWithStore(<SummaryBackdrop />, {
      checkout: summaryState({ quantity: 2, installments: 3 }),
      products: [PRODUCT],
    });

    const text = (s: string) => screen.getByText(s, { exact: false, normalizer: (t) => t.replace(/\s/g, ' ') });
    expect(text('379.800')).toBeInTheDocument();
    expect(text('3.000')).toBeInTheDocument();
    expect(text('8.000')).toBeInTheDocument();
    expect(screen.getAllByText(/390\.800/)).toHaveLength(2);
    expect(screen.getByText('•••• 4242')).toBeInTheDocument();
    expect(screen.getByText('3 cuotas')).toBeInTheDocument();
    expect(screen.getByText(/Calle 10 # 20-30, Medellín/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'términos y condiciones' })).toHaveAttribute(
      'href',
      ACCEPTANCE.termsUrl,
    );
  });

  it('pays only after the terms are accepted', async () => {
    api.createTransaction.mockResolvedValue(transaction());
    const user = userEvent.setup();
    const { store } = renderWithStore(<SummaryBackdrop />, {
      checkout: summaryState(),
      products: [PRODUCT],
    });
    const payButton = screen.getByRole('button', { name: /^Pagar/ });

    expect(payButton).toBeDisabled();
    await user.click(screen.getByRole('checkbox'));
    await user.click(payButton);

    expect(store.getState().checkout.step).toBe('result');
  });

  it('asks for new terms when it has none and shows errors', async () => {
    api.getAcceptanceTokens.mockResolvedValue(ACCEPTANCE);
    renderWithStore(<SummaryBackdrop />, {
      checkout: summaryState({
        acceptance: null,
        installments: 1,
        error: 'Ya no quedan suficientes unidades.',
      }),
      products: [PRODUCT],
    });

    expect(screen.getByRole('checkbox')).toBeDisabled();
    expect(await screen.findByRole('checkbox')).toBeEnabled();
    expect(api.getAcceptanceTokens).toHaveBeenCalledTimes(1);
    expect(screen.getByText('1 cuota')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Ya no quedan');
  });

  it('goes back to change the data, and locks while paying', async () => {
    const user = userEvent.setup();
    const { store, unmount } = renderWithStore(<SummaryBackdrop />, {
      checkout: summaryState(),
      products: [PRODUCT],
    });
    await user.click(screen.getByRole('button', { name: 'Cambiar datos' }));
    expect(store.getState().checkout.step).toBe('details');
    unmount();

    renderWithStore(<SummaryBackdrop />, {
      checkout: summaryState({ status: 'loading' }),
      products: [PRODUCT],
    });
    expect(screen.getByRole('button', { name: 'Pagando…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cambiar datos' })).toBeDisabled();
  });

  it('renders nothing until the product is loaded', () => {
    const { container } = renderWithStore(<SummaryBackdrop />, {
      checkout: summaryState(),
    });
    expect(container).toBeEmptyDOMElement();
  });
});
