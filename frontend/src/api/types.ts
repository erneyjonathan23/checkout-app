export interface Product {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  currency: 'COP';
  stock: number;
  imageUrl: string;
}

export interface AcceptanceTokens {
  acceptanceToken: string;
  termsUrl: string;
  personalDataAuthToken: string;
  personalDataAuthUrl: string;
}

export type TransactionStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'DECLINED'
  | 'VOIDED'
  | 'ERROR';

export interface Transaction {
  id: string;
  reference: string;
  status: TransactionStatus;
  productId: string;
  quantity: number;
  amounts: {
    productInCents: number;
    baseFeeInCents: number;
    deliveryFeeInCents: number;
    totalInCents: number;
  };
  currency: 'COP';
  createdAt: string;
  updatedAt: string;
  delivery: { status: string; recipientName: string; city: string } | null;
}

export interface CreateTransactionBody {
  productId: string;
  quantity: number;
  customer: { email: string; fullName: string; phoneNumber: string };
  delivery: { addressLine: string; city: string; region: string };
  payment: {
    cardToken: string;
    installments: number;
    acceptanceToken: string;
    personalDataAuthToken: string;
  };
}
