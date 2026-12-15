import { existsSync } from 'node:fs';
import { SEED_PRODUCTS } from '../products/infrastructure/persistence/seed-products';
import {
  createDocumentClient,
  createDynamoClient,
  databaseConfigFromEnv,
} from '../shared/infrastructure/database/database.config';
import {
  createTables,
  seedProducts,
} from '../shared/infrastructure/database/setup-dynamodb';

/** npm run db:setup — creates the DynamoDB tables and loads the products. */
async function main() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const config = databaseConfigFromEnv(process.env);
  if (config.kind !== 'dynamodb') {
    throw new Error('Set DATABASE=dynamodb to set up the tables');
  }
  const client = createDynamoClient(config);
  const db = createDocumentClient(config, client);
  const created = await createTables(client, config.tables);
  const inserted = await seedProducts(
    db,
    config.tables.products,
    SEED_PRODUCTS,
  );
  console.log(
    `Tables created: ${created.join(', ') || 'none (already there)'}`,
  );
  console.log(`Products inserted: ${inserted} of ${SEED_PRODUCTS.length}`);
  client.destroy();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
