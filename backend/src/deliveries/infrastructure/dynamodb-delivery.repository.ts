import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { isConditionFailed } from '../../shared/infrastructure/database/database.config';
import {
  Delivery,
  DeliveryRepository,
  DeliveryStatus,
} from '../domain/delivery';

/** Table key: transactionId, since each transaction has one delivery. */
export class DynamoDeliveryRepository extends DeliveryRepository {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly table: string,
  ) {
    super();
  }

  async save(delivery: Delivery): Promise<void> {
    await this.db.send(
      new PutCommand({ TableName: this.table, Item: delivery }),
    );
  }

  async findByTransactionId(transactionId: string): Promise<Delivery | null> {
    const { Item } = await this.db.send(
      new GetCommand({ TableName: this.table, Key: { transactionId } }),
    );
    return (Item as Delivery | undefined) ?? null;
  }

  async updateStatus(
    transactionId: string,
    status: DeliveryStatus,
  ): Promise<void> {
    try {
      await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { transactionId },
          UpdateExpression: 'SET #status = :status',
          ConditionExpression: 'attribute_exists(transactionId)',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':status': status },
        }),
      );
    } catch (error) {
      if (!isConditionFailed(error)) throw error;
    }
  }
}
