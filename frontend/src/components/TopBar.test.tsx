import { render, screen } from '@testing-library/react';
import { TopBar } from './TopBar';

describe('TopBar', () => {
  it('shows the store name and that the payment is secure', () => {
    render(<TopBar />);
    expect(screen.getByRole('banner')).toHaveTextContent('TiendaPago seguro');
  });
});
