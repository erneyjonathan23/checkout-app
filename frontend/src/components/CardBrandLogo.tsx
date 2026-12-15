import type { CardBrand } from '../domain/card';

/** Simple brand marks drawn in SVG: no image request, no layout shift. */
export function CardBrandLogo({ brand }: { brand: CardBrand | null }) {
  if (brand === 'VISA') {
    return (
      <svg className="brand" viewBox="0 0 48 16" role="img" aria-label="Visa">
        <text x="0" y="14" className="brand__visa">
          VISA
        </text>
      </svg>
    );
  }
  if (brand === 'MASTERCARD') {
    return (
      <svg className="brand" viewBox="0 0 40 24" role="img" aria-label="Mastercard">
        <circle cx="14" cy="12" r="10" fill="#eb001b" />
        <circle cx="26" cy="12" r="10" fill="#f79e1b" fillOpacity="0.9" />
      </svg>
    );
  }
  return null;
}
