import { Product } from '../../domain/product';

/** Dummy products: the test asks for a seeded store with no create endpoint. */
export const SEED_PRODUCTS: readonly Product[] = [
  {
    id: '3f1c2a9e-6b1d-4c3a-9f0e-1a2b3c4d5e01',
    name: 'Audífonos inalámbricos',
    description:
      'Audífonos Bluetooth con cancelación de ruido y 30 horas de batería.',
    priceInCents: 18990000,
    currency: 'COP',
    stock: 12,
    imageUrl: '/images/headphones.webp',
  },
  {
    id: '3f1c2a9e-6b1d-4c3a-9f0e-1a2b3c4d5e02',
    name: 'Reloj inteligente',
    description: 'Reloj con GPS, ritmo cardiaco y resistencia al agua.',
    priceInCents: 32990000,
    currency: 'COP',
    stock: 5,
    imageUrl: '/images/smartwatch.webp',
  },
  {
    id: '3f1c2a9e-6b1d-4c3a-9f0e-1a2b3c4d5e03',
    name: 'Parlante portátil',
    description: 'Parlante resistente al agua con 12 horas de batería.',
    priceInCents: 9990000,
    currency: 'COP',
    stock: 20,
    imageUrl: '/images/speaker.webp',
  },
];
