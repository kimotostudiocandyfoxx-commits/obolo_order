/**
 * The payment provider seam (stage 6A). The core talks to a provider only through this interface, so KOMOJU (first) and Stripe (possible later) are
 * interchangeable and the whole flow is testable with the fake. Nothing here ever holds a card number: the buyer pays on the provider's hosted page.
 */
export type PayEventType = 'captured' | 'authorized' | 'expired' | 'failed' | 'cancelled' | 'refunded';

export interface PayEvent {
  /** the provider's own event id: a delivery seen twice is processed once */
  id: string;
  type: PayEventType;
  /** our order id, as we gave it to the provider (external order number) */
  orderId?: string;
  sessionId?: string;
  paymentId?: string;
  amountYen?: number;
  currency?: string;
  /** when the provider says whether this is a live or sandbox event */
  livemode?: boolean;
}

export interface PayProvider {
  readonly name: 'komoju' | 'fake';
  /** does the configured key make real charges? (recorded on every order) */
  readonly livemode: boolean;
  createSession(o: { orderId: string; amountYen: number; description: string; returnUrl: string; email?: string | null; idempotencyKey: string }): Promise<{ sessionId: string; url: string }>;
  /** null = the signature is wrong (the route answers 400 and nothing is read from the body); an event of a type we do not use comes back as null `type` handled by `parse` */
  verifyAndParse(raw: Buffer, headers: Record<string, string | string[] | undefined>): PayEvent | 'bad_signature' | 'ignored';
  /** the session's state, for the buyer's return page when the webhook is late */
  fetchSession(sessionId: string): Promise<{ status: 'pending' | 'completed' | 'cancelled' | 'expired'; paymentId?: string; paymentStatus?: string; amountYen?: number; currency?: string } | null>;
  refund(o: { paymentId: string; amountYen: number; idempotencyKey: string; reason: string }): Promise<{ refundId: string }>;
}

export class PayError extends Error {
  constructor(readonly code: 'provider_error' | 'provider_rejected', message: string) {
    super(message);
    this.name = 'PayError';
  }
}
