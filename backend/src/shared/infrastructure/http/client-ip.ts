/**
 * Client IP from CloudFront's `CloudFront-Viewer-Address` header
 * ("203.0.113.7:46532" or "2001:db8::1:46532"): the address without the port.
 */
export const ipFromViewerAddress = (
  header: string | string[] | undefined,
): string | undefined => {
  const value = Array.isArray(header) ? header[0] : header;
  if (!value) return undefined;
  const lastColon = value.lastIndexOf(':');
  const ip = lastColon > 0 ? value.slice(0, lastColon) : value;
  return ip.trim() || undefined;
};
