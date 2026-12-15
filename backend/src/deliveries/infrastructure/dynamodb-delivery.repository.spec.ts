import { GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import {
  conditionFailed,
  documentClient,
} from '../../../test/support/dynamodb';
import { Delivery } from '../domain/delivery';
import { DynamoDeliveryRepository } from './dynamodb-delivery.repository';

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

describe('DynamoDeliveryRepository', () => {
  const client = documentClient();
  const db = mockClient(client);
  const repository = new DynamoDeliveryRepository(client, 'deliveries');

  beforeEach(() => db.reset());

  it('saves and finds by transaction', async () => {
    db.on(PutCommand).resolves({});
    db.on(GetCommand, { Key: { transactionId: 't-1' } }).resolves({
      Item: DELIVERY,
    });
    db.on(GetCommand, { Key: { transactionId: 't-2' } }).resolves({});

    await repository.save(DELIVERY);

    expect(db.commandCalls(PutCommand)[0].args[0].input).toEqual({
      TableName: 'deliveries',
      Item: DELIVERY,
    });
    await expect(repository.findByTransactionId('t-1')).resolves.toEqual(
      DELIVERY,
    );
    await expect(repository.findByTransactionId('t-2')).resolves.toBeNull();
  });

  it('updates the status only if the delivery exists', async () => {
    db.on(UpdateCommand).resolvesOnce({}).rejectsOnce(conditionFailed());

    await repository.updateStatus('t-1', 'ASSIGNED');
    await expect(
      repository.updateStatus('missing', 'CANCELLED'),
    ).resolves.toBeUndefined();

    expect(db.commandCalls(UpdateCommand)[0].args[0].input).toMatchObject({
      Key: { transactionId: 't-1' },
      ConditionExpression: 'attribute_exists(transactionId)',
      ExpressionAttributeValues: { ':status': 'ASSIGNED' },
    });
  });

  it('lets other DynamoDB errors through', async () => {
    db.on(UpdateCommand).rejects(new Error('throttled'));
    await expect(repository.updateStatus('t-1', 'ASSIGNED')).rejects.toThrow(
      'throttled',
    );
  });
});
