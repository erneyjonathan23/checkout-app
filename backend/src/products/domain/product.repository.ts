import { Product } from './product';

/**
 * Port: the domain says what it needs, the infrastructure decides how.
 * An abstract class (instead of an interface) so Nest can use it as a token.
 */
export abstract class ProductRepository {
  abstract findAll(): Promise<Product[]>;
  abstract findById(id: string): Promise<Product | null>;
  /**
   * Takes `quantity` units out of the stock only if there are enough, in one
   * atomic step, so two payments at the same time cannot oversell.
   * Returns false when there was not enough stock.
   */
  abstract reserveStock(id: string, quantity: number): Promise<boolean>;
  /** Gives back units reserved for a payment that did not go through. */
  abstract releaseStock(id: string, quantity: number): Promise<void>;
}
