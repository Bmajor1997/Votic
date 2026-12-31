/** A failure that the same request may get past on another try: no connection, a timeout, or a fault on the server. */
export class RetryableError extends Error {}
