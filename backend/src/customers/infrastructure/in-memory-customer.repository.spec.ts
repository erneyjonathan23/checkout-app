import { InMemoryCustomerRepository } from './in-memory-customer.repository';

describe('InMemoryCustomerRepository', () => {
  it('keeps one customer per email, ignoring case', async () => {
    let n = 0;
    const repository = new InMemoryCustomerRepository(() => `c-${++n}`);
    const first = await repository.upsertByEmail({
      email: 'Ana@Example.com',
      fullName: 'Ana',
      phoneNumber: '3001234567',
    });
    const again = await repository.upsertByEmail({
      email: 'ana@example.com',
      fullName: 'Ana Pérez',
      phoneNumber: '3007654321',
    });

    expect(first).toEqual({
      id: 'c-1',
      email: 'ana@example.com',
      fullName: 'Ana',
      phoneNumber: '3001234567',
    });
    expect(again).toMatchObject({ id: 'c-1', fullName: 'Ana Pérez' });
  });

  it('creates random ids by default', async () => {
    const customer = await new InMemoryCustomerRepository().upsertByEmail({
      email: 'a@b.co',
      fullName: 'Ana',
      phoneNumber: '3001234567',
    });
    expect(customer.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
