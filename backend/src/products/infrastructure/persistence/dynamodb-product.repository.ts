import {
  DynamoDBDocumentClient,
  GetCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { isConditionFailed } from '../../../shared/infrastructure/database/database.config';
import { Product } from '../../domain/product';
import { ProductRepository } from '../../domain/product.repository';

/** Table key: id. */
export class DynamoProductRepository extends ProductRepository {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly table: string,
  ) {
    super();
  }

  async findAll(): Promise<Product[]> {
    const products: Product[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const page = await this.db.send(
        new ScanCommand({ TableName: this.table, ExclusiveStartKey: startKey }),
      );
      products.push(...((page.Items ?? []) as Product[]));
      startKey = page.LastEvaluatedKey;
    } while (startKey);
    return products.sort((a, b) => a.name.localeCompare(b.name));
  }

  async findById(id: string): Promise<Product | null> {
    const { Item } = await this.db.send(
      new GetCommand({ TableName: this.table, Key: { id } }),
    );
    return (Item as Product | undefined) ?? null;
  }

  /** The condition makes the check and the update one atomic step. */
  async reserveStock(id: string, quantity: number): Promise<boolean> {
    try {
      await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { id },
          UpdateExpression: 'SET stock = stock - :quantity',
          ConditionExpression: 'attribute_exists(id) AND stock >= :quantity',
          ExpressionAttributeValues: { ':quantity': quantity },
        }),
      );
      return true;
    } catch (error) {
      if (isConditionFailed(error)) return false;
      throw error;
    }
  }

  async releaseStock(id: string, quantity: number): Promise<void> {
    try {
      await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { id },
          UpdateExpression: 'SET stock = stock + :quantity',
          ConditionExpression: 'attribute_exists(id)',
          ExpressionAttributeValues: { ':quantity': quantity },
        }),
      );
    } catch (error) {
      if (!isConditionFailed(error)) throw error;
    }
  }
}
