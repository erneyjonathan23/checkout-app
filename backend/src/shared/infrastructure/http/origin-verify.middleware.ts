import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const ORIGIN_VERIFY_HEADER = 'x-origin-verify';

const sameSecret = (given: string, expected: string): boolean => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Only CloudFront knows the secret it adds to every request, so calls that
 * skip it (and its security headers) straight to the API are refused.
 */
export const originVerify =
  (secret: string) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const given = req.headers[ORIGIN_VERIFY_HEADER];
    if (typeof given === 'string' && sameSecret(given, secret)) {
      next();
      return;
    }
    res.status(403).json({ message: 'Forbidden' });
  };
