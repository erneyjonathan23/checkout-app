import { Product } from './product';

/**
 * Port: the domain says what it needs, the infrastructure decides how.
 * An abstract class (instead of an interface) so Nest can use it as a token.
 */
export abstract class ProductRepository {
  abstract findAll(): Promise<Product[]>;
  abstract findById(id: string): Promise<Product | null>;
}
