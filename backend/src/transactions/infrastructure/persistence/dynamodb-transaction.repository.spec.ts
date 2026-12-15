import { GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import {
  conditionFailed,
  documentClient,
} from '../../../../test/support/dynamodb';
import { Transaction } from '../../domain/transaction';
import { DynamoTransactionRepository } from './dynamodb-transaction.repository';

const TRANSACTION: Transaction = {
  id: 't-1',
  reference: 't-1',
  productId: 'p-1',
  customerId: 'c-1',
  quantity: 1,
  amounts: {
    productInCents: 100,
    baseFeeInCents: 0,
    deliveryFeeInCents: 0,
    totalInCents: 100,
  },
  currency: 'COP',
  status: 'PENDING',
  createdAt: '2026-12-15T11:00:00.000Z',
  updatedAt: '2026-12-15T11:00:00.000Z',
};

describe('DynamoTransactionRepository', () => {
  const client = documentClient();
  const db = mockClient(client);
  const repository = new DynamoTransactionRepository(
    client,
    'transactions',
    () => new Date('2026-12-15T12:00:00Z'),
  );

  beforeEach(() => db.reset());

  it('saves without overwriting an existing id', async () => {
    db.on(PutCommand).resolves({});
    await repository.save(TRANSACTION);
    expect(db.commandCalls(PutCommand)[0].args[0].input).toEqual({
      TableName: 'transactions',
      Item: TRANSACTION,
      ConditionExpression: 'attribute_not_exists(id)',
    });
  });

  it('finds by id or returns null', async () => {
    db.on(GetCommand, { Key: { id: 't-1' } }).resolves({ Item: TRANSACTION });
    db.on(GetCommand, { Key: { id: 'missing' } }).resolves({});
    await expect(repository.findById('t-1')).resolves.toEqual(TRANSACTION);
    await expect(repository.findById('missing')).resolves.toBeNull();
  });

  it('settles only while PENDING, with status and provider id', async () => {
    const approved = { ...TRANSACTION, status: 'APPROVED' };
    db.on(UpdateCommand).resolves({ Attributes: approved });

    await expect(
      repository.updateIfPending('t-1', {
        status: 'APPROVED',
        gatewayTransactionId: 'gw-1',
      }),
    ).resolves.toEqual(approved);
    expect(db.commandCalls(UpdateCommand)[0].args[0].input).toMatchObject({
      Key: { id: 't-1' },
      UpdateExpression:
        'SET updatedAt = :updatedAt, #status = :status, gatewayTransactionId = :gatewayTransactionId',
      ConditionExpression: '#status = :pending',
      ExpressionAttributeValues: {
        ':pending': 'PENDING',
        ':updatedAt': '2026-12-15T12:00:00.000Z',
        ':status': 'APPROVED',
        ':gatewayTransactionId': 'gw-1',
      },
      ReturnValues: 'ALL_NEW',
    });
  });

  it('can store only the provider id', async () => {
    db.on(UpdateCommand).resolves({ Attributes: TRANSACTION });
    await repository.updateIfPending('t-1', { gatewayTransactionId: 'gw-1' });
    expect(
      db.commandCalls(UpdateCommand)[0].args[0].input.UpdateExpression,
    ).toBe(
      'SET updatedAt = :updatedAt, gatewayTransactionId = :gatewayTransactionId',
    );
  });

  it('returns null when it was already settled', async () => {
    db.on(UpdateCommand).rejects(conditionFailed());
    await expect(
      repository.updateIfPending('t-1', { status: 'DECLINED' }),
    ).resolves.toBeNull();
  });

  it('lets other DynamoDB errors through', async () => {
    db.on(UpdateCommand).rejects(new Error('throttled'));
    await expect(
      repository.updateIfPending('t-1', { status: 'DECLINED' }),
    ).rejects.toThrow('throttled');
  });

  it('uses the real clock by default', async () => {
    db.on(UpdateCommand).resolves({ Attributes: TRANSACTION });
    await new DynamoTransactionRepository(
      client,
      'transactions',
    ).updateIfPending('t-1', { status: 'ERROR' });
    const values = db.commandCalls(UpdateCommand)[0].args[0].input
      .ExpressionAttributeValues as Record<string, string>;
    expect(Date.parse(values[':updatedAt'])).not.toBeNaN();
  });
});
