import {
  Delivery,
  DeliveryRepository,
  DeliveryStatus,
} from '../domain/delivery';

export class InMemoryDeliveryRepository extends DeliveryRepository {
  private readonly deliveries = new Map<string, Delivery>();

  save(delivery: Delivery): Promise<void> {
    this.deliveries.set(delivery.id, delivery);
    return Promise.resolve();
  }

  findByTransactionId(transactionId: string): Promise<Delivery | null> {
    const found = [...this.deliveries.values()].find(
      (delivery) => delivery.transactionId === transactionId,
    );
    return Promise.resolve(found ?? null);
  }

  updateStatus(id: string, status: DeliveryStatus): Promise<void> {
    const delivery = this.deliveries.get(id);
    if (delivery) this.deliveries.set(id, { ...delivery, status });
    return Promise.resolve();
  }
}
