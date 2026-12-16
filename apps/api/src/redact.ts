/** A URL for the logs: the values of secret query parameters (an order link's `token`) replaced. */
export function redactSecrets(url: string): string {
  return url.replace(/([?&](?:token|t)=)[^&#]*/gi, '$1[redacted]');
}
