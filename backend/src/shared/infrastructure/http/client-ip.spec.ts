import { ipFromViewerAddress } from './client-ip';

describe('ipFromViewerAddress', () => {
  it.each([
    ['203.0.113.7:46532', '203.0.113.7'],
    ['2001:db8::1:46532', '2001:db8::1'],
    [['198.51.100.2:1234', 'ignored'], '198.51.100.2'],
    ['203.0.113.7', '203.0.113.7'],
  ])('reads %p as %p', (header, ip) => {
    expect(ipFromViewerAddress(header)).toBe(ip);
  });

  it.each([undefined, '', [], ' :80'])('has no IP for %p', (header) => {
    expect(ipFromViewerAddress(header)).toBeUndefined();
  });
});
