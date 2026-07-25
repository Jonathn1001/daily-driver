import { SetMetadata } from '@nestjs/common';

export const RESPONSE_MESSAGE = 'response_message';

/**
 * Sets the `message` field of the response envelope for a route (or every
 * route on a controller). Without it the envelope falls back to a generic
 * "Request successful" — which is why per-endpoint messages used to be nested
 * inside `data` instead of surfacing where callers look for them.
 */
export const ResponseMessage = (message: string) =>
  SetMetadata(RESPONSE_MESSAGE, message);
