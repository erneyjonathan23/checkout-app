import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PRODUCT, SOLD_OUT } from '../../test/fixtures';
import { renderWithStore } from '../../test/render';
import { backendApi } from '../api/backend';
import { ProductPage } from './ProductPage';

jest.mock('../api/backend');
const api = jest.mocked(backendApi);

describe('ProductPage', () => {
  it('shows each product with its price and stock', () => {
    renderWithStore(<ProductPage />, { products: [PRODUCT, SOLD_OUT] });

    const [available, soldOut] = screen.getAllByRole('article');
    expect(within(available).getByText('Audífonos inalámbricos')).toBeInTheDocument();
    expect(within(available).getByText(/189\.900/)).toBeInTheDocument();
    expect(within(available).getByText('3 disponibles')).toBeInTheDocument();
    expect(within(soldOut).getByText('Agotado')).toBeInTheDocument();
    expect(
      within(soldOut).getByRole('button', { name: /pagar con tarjeta/i }),
    ).toBeDisabled();
  });

  it('chooses a quantity within the stock and opens the checkout', async () => {
    const user = userEvent.setup();
    const { store } = renderWithStore(<ProductPage />, { products: [PRODUCT] });
    const less = screen.getByRole('button', { name: 'Quitar uno' });
    const more = screen.getByRole('button', { name: 'Agregar uno' });

    expect(less).toBeDisabled();
    await user.click(more);
    await user.click(more);
    expect(more).toBeDisabled();
    await user.click(less);
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('2');

    await user.click(screen.getByRole('button', { name: /pagar con tarjeta/i }));
    expect(store.getState().checkout).toMatchObject({
      step: 'details',
      productId: PRODUCT.id,
      quantity: 2,
    });
  });

  it('shows the loading state and lets the customer retry an error', async () => {
    const user = userEvent.setup();
    const { store } = renderWithStore(<ProductPage />);
    store.dispatch({ type: 'products/fetch/pending' });
    expect(await screen.findByText('Cargando productos…')).toBeInTheDocument();
    expect(screen.getAllByTestId('product-skeleton')).toHaveLength(3);

    store.dispatch({
      type: 'products/fetch/rejected',
      error: { message: 'Sin conexión' },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');

    api.getProducts.mockResolvedValue([PRODUCT]);
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('3 disponibles')).toBeInTheDocument();
  });
});
