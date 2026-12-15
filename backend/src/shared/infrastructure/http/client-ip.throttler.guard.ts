import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ipFromViewerAddress } from './client-ip';

/**
 * Rate limits per real client. Behind CloudFront every request reaches the
 * API from a CloudFront address, so the viewer's address is taken from the
 * header CloudFront adds. It is trusted only when TRUST_CDN_HEADERS=true,
 * which the deployment sets together with the origin secret that keeps
 * anyone from reaching the API without going through CloudFront.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, any>): Promise<string> {
    const headers = (req.headers ?? {}) as Record<string, string | undefined>;
    const viewer =
      process.env.TRUST_CDN_HEADERS === 'true'
        ? ipFromViewerAddress(headers['cloudfront-viewer-address'])
        : undefined;
    return Promise.resolve(viewer ?? (req.ip as string));
  }
}
