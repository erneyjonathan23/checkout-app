import { mockFetch } from '../../test/fetch';
import { VALID_CARD } from '../../test/fixtures';
import { tokenizeCard } from './cardTokenizer';

describe('tokenizeCard', () => {
  it('sends the card to the provider with the public key', async () => {
    const fetch = mockFetch({ status: 201, body: { data: { id: 'tok_1' } } });

    await expect(tokenizeCard(VALID_CARD)).resolves.toBe('tok_1');

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('http://payments.test/v1/tokens/cards');
    expect(init.headers.Authorization).toBe('Bearer pub_test');
    expect(JSON.parse(init.body)).toEqual({
      number: '4242424242424242',
      cvc: '123',
      exp_month: '08',
      exp_year: '29',
      card_holder: 'Ana Pérez',
    });
  });

  it('rejects a malformed expiry without calling the provider', async () => {
    const fetch = mockFetch();
    await expect(
      tokenizeCard({ ...VALID_CARD, expiry: '8/29' }),
    ).rejects.toThrow('Fecha de vencimiento inválida');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('hides the provider message behind a generic one', async () => {
    mockFetch(
      { status: 422, body: { message: 'number 4242… invalid' } },
      new TypeError('offline'),
    );
    await expect(tokenizeCard(VALID_CARD)).rejects.toMatchObject({
      status: 422,
      message: 'No pudimos validar la tarjeta. Revisa los datos.',
    });
    await expect(tokenizeCard(VALID_CARD)).rejects.toMatchObject({ status: 0 });
  });
});
