import { GetCommand, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import {
  conditionFailed,
  documentClient,
} from '../../../../test/support/dynamodb';
import { DynamoProductRepository } from './dynamodb-product.repository';
import { SEED_PRODUCTS } from './seed-products';

describe('DynamoProductRepository', () => {
  const client = documentClient();
  const db = mockClient(client);
  const repository = new DynamoProductRepository(client, 'products');
  const [a, b, c] = SEED_PRODUCTS;

  beforeEach(() => db.reset());

  it('scans every page and sorts by name', async () => {
    db.on(ScanCommand)
      .resolvesOnce({ Items: [c, a], LastEvaluatedKey: { id: a.id } })
      .resolvesOnce({ Items: [b] });

    const products = await repository.findAll();

    expect(products.map((p) => p.name)).toEqual(
      [a, b, c].map((p) => p.name).sort((x, y) => x.localeCompare(y)),
    );
    expect(db.commandCalls(ScanCommand)[1].args[0].input).toMatchObject({
      ExclusiveStartKey: { id: a.id },
    });
  });

  it('returns an empty list for an empty table', async () => {
    db.on(ScanCommand).resolves({});
    await expect(repository.findAll()).resolves.toEqual([]);
  });

  it('finds by id or returns null', async () => {
    db.on(GetCommand, { Key: { id: a.id } }).resolves({ Item: a });
    db.on(GetCommand, { Key: { id: 'missing' } }).resolves({});
    await expect(repository.findById(a.id)).resolves.toEqual(a);
    await expect(repository.findById('missing')).resolves.toBeNull();
  });

  it('reserves stock with a condition in the same update', async () => {
    db.on(UpdateCommand).resolves({});
    await expect(repository.reserveStock(a.id, 2)).resolves.toBe(true);
    expect(db.commandCalls(UpdateCommand)[0].args[0].input).toMatchObject({
      TableName: 'products',
      Key: { id: a.id },
      UpdateExpression: 'SET stock = stock - :quantity',
      ConditionExpression: 'attribute_exists(id) AND stock >= :quantity',
      ExpressionAttributeValues: { ':quantity': 2 },
    });
  });

  it('answers false when there is not enough stock', async () => {
    db.on(UpdateCommand).rejects(conditionFailed());
    await expect(repository.reserveStock(a.id, 99)).resolves.toBe(false);
  });

  it('gives stock back and ignores a missing product', async () => {
    db.on(UpdateCommand).resolvesOnce({}).rejectsOnce(conditionFailed());
    await repository.releaseStock(a.id, 1);
    await expect(
      repository.releaseStock('missing', 1),
    ).resolves.toBeUndefined();
    expect(db.commandCalls(UpdateCommand)[0].args[0].input).toMatchObject({
      UpdateExpression: 'SET stock = stock + :quantity',
    });
  });

  it('lets other DynamoDB errors through', async () => {
    db.on(UpdateCommand).rejects(new Error('throttled'));
    await expect(repository.reserveStock(a.id, 1)).rejects.toThrow('throttled');
    await expect(repository.releaseStock(a.id, 1)).rejects.toThrow('throttled');
  });
});
