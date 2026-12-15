import { Delivery } from '../domain/delivery';
import { InMemoryDeliveryRepository } from './in-memory-delivery.repository';

const DELIVERY: Delivery = {
  id: 'd-1',
  transactionId: 't-1',
  productId: 'p-1',
  customerId: 'c-1',
  recipientName: 'Ana',
  phoneNumber: '3001234567',
  address: {
    addressLine: 'Calle 10',
    city: 'Medellín',
    region: 'Antioquia',
    country: 'CO',
  },
  status: 'PENDING',
};

describe('InMemoryDeliveryRepository', () => {
  it('saves, finds by transaction and updates the status', async () => {
    const repository = new InMemoryDeliveryRepository();
    await repository.save(DELIVERY);
    await repository.updateStatus('d-1', 'ASSIGNED');
    await repository.updateStatus('missing', 'CANCELLED');

    await expect(repository.findByTransactionId('t-1')).resolves.toEqual({
      ...DELIVERY,
      status: 'ASSIGNED',
    });
    await expect(repository.findByTransactionId('t-2')).resolves.toBeNull();
  });
});
