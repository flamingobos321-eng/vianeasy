// Keep this alias aligned with the browser's Clerk host selection.
// Do not normalize the request/origin headers used for CSRF checks.
export function canonicalClerkHost(host: string): string {
  return host.replace(/^www\.(vianeasy\.com)(:\d+)?$/i, "vianeasy.com$2");
}
