import { config } from '../runtimeConfig';
import type { Fees } from '../domain/checkout';
import { requestJson } from './http';
import type {
  AcceptanceTokens,
  CreateTransactionBody,
  Product,
  Transaction,
} from './types';

const url = (path: string) => `${config.apiUrl}${path}`;

export const backendApi = {
  getProducts: () => requestJson<Product[]>(url('/products')),
  getFees: () => requestJson<Fees>(url('/fees')),
  getAcceptanceTokens: () =>
    requestJson<AcceptanceTokens>(url('/acceptance-tokens')),
  createTransaction: (body: CreateTransactionBody) =>
    requestJson<Transaction>(url('/transactions'), {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getTransaction: (id: string) =>
    requestJson<Transaction>(url(`/transactions/${encodeURIComponent(id)}`)),
};
