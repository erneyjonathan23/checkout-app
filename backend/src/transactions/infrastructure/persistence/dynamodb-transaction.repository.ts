import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { isConditionFailed } from '../../../shared/infrastructure/database/database.config';
import {
  Transaction,
  TransactionPatch,
  TransactionRepository,
} from '../../domain/transaction';

/** Table key: id. */
export class DynamoTransactionRepository extends TransactionRepository {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly table: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    super();
  }

  async save(transaction: Transaction): Promise<void> {
    await this.db.send(
      new PutCommand({
        TableName: this.table,
        Item: transaction,
        ConditionExpression: 'attribute_not_exists(id)',
      }),
    );
  }

  async findById(id: string): Promise<Transaction | null> {
    const { Item } = await this.db.send(
      new GetCommand({ TableName: this.table, Key: { id } }),
    );
    return (Item as Transaction | undefined) ?? null;
  }

  /** The condition on status makes "settle only once" hold across servers. */
  async updateIfPending(
    id: string,
    patch: TransactionPatch,
  ): Promise<Transaction | null> {
    const sets = ['updatedAt = :updatedAt'];
    const values: Record<string, unknown> = {
      ':pending': 'PENDING',
      ':updatedAt': this.now().toISOString(),
    };
    if (patch.status) {
      sets.push('#status = :status');
      values[':status'] = patch.status;
    }
    if (patch.gatewayTransactionId) {
      sets.push('gatewayTransactionId = :gatewayTransactionId');
      values[':gatewayTransactionId'] = patch.gatewayTransactionId;
    }
    try {
      const { Attributes } = await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { id },
          UpdateExpression: `SET ${sets.join(', ')}`,
          ConditionExpression: '#status = :pending',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: values,
          ReturnValues: 'ALL_NEW',
        }),
      );
      return Attributes as Transaction;
    } catch (error) {
      if (isConditionFailed(error)) return null;
      throw error;
    }
  }
}
