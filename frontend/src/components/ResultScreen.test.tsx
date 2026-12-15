import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PRODUCT, summaryState, transaction } from '../../test/fixtures';
import { renderWithStore } from '../../test/render';
import { backendApi } from '../api/backend';
import type { TransactionStatus } from '../api/types';
import { ResultScreen } from './ResultScreen';

jest.mock('../api/backend');
const api = jest.mocked(backendApi);

const resultState = (status: TransactionStatus = 'PENDING', polls = 0) =>
  summaryState({ step: 'result', transaction: transaction(status), polls });

describe('ResultScreen', () => {
  it('polls while PENDING and shows the approval', async () => {
    api.getTransaction
      .mockResolvedValueOnce(transaction('PENDING'))
      .mockResolvedValueOnce(transaction('APPROVED'));
    renderWithStore(<ResultScreen />, { checkout: resultState() });

    expect(screen.getByRole('heading')).toHaveTextContent('Procesando tu pago');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(await screen.findByText('¡Pago aprobado!')).toBeInTheDocument();
    expect(api.getTransaction).toHaveBeenCalledTimes(2);
    expect(screen.getByText(transaction().reference)).toBeInTheDocument();
  });

  it.each([
    ['DECLINED', 'Pago rechazado'],
    ['VOIDED', 'Pago anulado'],
    ['ERROR', 'No pudimos procesar el pago'],
  ] as const)('explains a %s payment', (status, title) => {
    renderWithStore(<ResultScreen />, { checkout: resultState(status) });
    expect(screen.getByRole('heading')).toHaveTextContent(title);
    expect(api.getTransaction).not.toHaveBeenCalled();
  });

  it('stops polling after the limit and lets the customer leave', () => {
    renderWithStore(<ResultScreen />, { checkout: resultState('PENDING', 3) });
    expect(screen.getByText(/aún no responde/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Volver a la tienda' })).toBeInTheDocument();
  });

  it('goes back to the store and reloads the stock', async () => {
    api.getProducts.mockResolvedValue([{ ...PRODUCT, stock: 2 }]);
    const user = userEvent.setup();
    const { store } = renderWithStore(<ResultScreen />, {
      checkout: resultState('APPROVED'),
    });

    await user.click(screen.getByRole('button', { name: 'Volver a la tienda' }));

    expect(store.getState().checkout.step).toBe('product');
    await waitFor(() =>
      expect(store.getState().products.items[0].stock).toBe(2),
    );
  });

  it('renders nothing without a transaction', () => {
    const { container } = renderWithStore(<ResultScreen />);
    expect(container).toBeEmptyDOMElement();
  });
});
