import {
  Delivery,
  DeliveryRepository,
  DeliveryStatus,
} from '../domain/delivery';

/** Keyed by transaction: each transaction has one delivery. */
export class InMemoryDeliveryRepository extends DeliveryRepository {
  private readonly deliveries = new Map<string, Delivery>();

  save(delivery: Delivery): Promise<void> {
    this.deliveries.set(delivery.transactionId, delivery);
    return Promise.resolve();
  }

  findByTransactionId(transactionId: string): Promise<Delivery | null> {
    return Promise.resolve(this.deliveries.get(transactionId) ?? null);
  }

  updateStatus(transactionId: string, status: DeliveryStatus): Promise<void> {
    const delivery = this.deliveries.get(transactionId);
    if (delivery) this.deliveries.set(transactionId, { ...delivery, status });
    return Promise.resolve();
  }
}
