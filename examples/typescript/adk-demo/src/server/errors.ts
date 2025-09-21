import type { PaymentRequirements } from "x402/types";

export class X402PaymentRequiredException extends Error {
  constructor(
    public readonly productName: string,
    private readonly accepts: PaymentRequirements[],
    message?: string
  ) {
    super(message ?? `Payment required for ${productName}`);
    this.name = "X402PaymentRequiredException";
  }

  getAcceptsArray(): PaymentRequirements[] {
    return this.accepts;
  }
}
