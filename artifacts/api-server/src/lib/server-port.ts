export const DEFAULT_SERVER_PORT = 3000;

export function resolveServerPort(rawPort: string | undefined): number {
  const port = rawPort === undefined ? DEFAULT_SERVER_PORT : Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  return port;
}
