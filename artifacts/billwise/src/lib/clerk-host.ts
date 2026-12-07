// Only normalize VianEasy's known www alias. Other managed/custom domains
// must retain Clerk's normal host-based key selection.
export function canonicalClerkHost(host: string): string {
  return host.replace(/^www\.(vianeasy\.com)(:\d+)?$/i, "vianeasy.com$2");
}
