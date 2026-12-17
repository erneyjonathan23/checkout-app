import { useState } from 'react';
import type { Product } from '../api/types';
import { formatCop } from '../domain/money';
import { openCheckout } from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { fetchProducts } from '../store/productsSlice';

function ProductCard({ product }: { product: Product }) {
  const dispatch = useAppDispatch();
  const [quantity, setQuantity] = useState(1);
  const soldOut = product.stock === 0;
  const max = Math.min(product.stock, 10);

  return (
    <article className="product">
      <img
        className="product__image"
        src={product.imageUrl}
        alt={product.name}
        width={320}
        height={240}
        loading="lazy"
        decoding="async"
      />
      <div className="product__body">
        <h2 className="product__name">{product.name}</h2>
        <p className="product__description">{product.description}</p>
        <p className="product__price">{formatCop(product.priceInCents)}</p>
        <p className={`product__stock${soldOut ? ' product__stock--out' : ''}`}>
          {soldOut ? 'Agotado' : `${product.stock} disponibles`}
        </p>
        {!soldOut && (
          <div className="quantity" role="group" aria-label="Cantidad">
            <button
              type="button"
              aria-label="Quitar uno"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
            >
              −
            </button>
            <output aria-live="polite">{quantity}</output>
            <button
              type="button"
              aria-label="Agregar uno"
              onClick={() => setQuantity((q) => Math.min(max, q + 1))}
              disabled={quantity >= max}
            >
              +
            </button>
          </div>
        )}
        <button
          type="button"
          className="button button--primary"
          disabled={soldOut}
          onClick={() =>
            dispatch(openCheckout({ productId: product.id, quantity }))
          }
        >
          Pagar con tarjeta de crédito
        </button>
      </div>
    </article>
  );
}

/** Grey card with the same shape as a product, shown while loading. */
function ProductSkeleton() {
  return (
    <div
      className="product product--skeleton"
      aria-hidden="true"
      data-testid="product-skeleton"
    >
      <div className="product__image skeleton" />
      <div className="product__body">
        <div className="skeleton skeleton--title" />
        <div className="skeleton skeleton--text" />
        <div className="skeleton skeleton--text skeleton--short" />
        <div className="skeleton skeleton--price" />
        <div className="skeleton skeleton--button" />
      </div>
    </div>
  );
}

export function ProductPage() {
  const dispatch = useAppDispatch();
  const { items, status, error } = useAppSelector((state) => state.products);

  return (
    <main className="page">
      <header className="page__header">
        <h1>Productos</h1>
        <p>Paga seguro con tu tarjeta de crédito.</p>
      </header>
      {status === 'loading' && items.length === 0 && (
        <p className="visually-hidden" role="status">
          Cargando productos…
        </p>
      )}
      {status === 'failed' && (
        <div className="notice notice--error" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="button"
            onClick={() => void dispatch(fetchProducts())}
          >
            Reintentar
          </button>
        </div>
      )}
      <section className="products" aria-label="Productos">
        {status === 'loading' && items.length === 0
          ? [0, 1, 2].map((i) => <ProductSkeleton key={i} />)
          : items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
      </section>
    </main>
  );
}
