export enum PaymentStatus {
  PAYMENT_REQUIRED = "payment-required",
  PAYMENT_SUBMITTED = "payment-submitted",
  PAYMENT_VERIFIED = "payment-verified",
  PAYMENT_REJECTED = "payment-rejected",
  PAYMENT_COMPLETED = "payment-completed",
  PAYMENT_FAILED = "payment-failed"
}

export const x402Metadata = {
  STATUS_KEY: "x402.payment.status",
  REQUIRED_KEY: "x402.payment.required",
  PAYLOAD_KEY: "x402.payment.payload",
  RECEIPTS_KEY: "x402.payment.receipts",
  ERROR_KEY: "x402.payment.error"
} as const;
