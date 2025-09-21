import type { PaymentPayload } from "x402/types";
import { createPaymentHeader, selectPaymentRequirements, x402Version } from "x402";
import { safeBase64Decode } from "x402/shared";
import { createSigner } from "x402/types";

import type { X402PaymentRequiredResponse } from "../shared/x402Utils.js";

export interface Wallet {
  signPayment(requirements: X402PaymentRequiredResponse): Promise<PaymentPayload>;
}

const PRIVATE_KEY =
  "0x0000000000000000000000000000000000000000000000000000000000000001" as const;

export class MockLocalWallet implements Wallet {
  async signPayment(
    requirements: X402PaymentRequiredResponse
  ): Promise<PaymentPayload> {
    if (!requirements.accepts || requirements.accepts.length === 0) {
      throw new Error("No payment options provided by the merchant.");
    }

    const selected = selectPaymentRequirements(requirements.accepts);
    const signer = await createSigner(selected.network, PRIVATE_KEY);
    const header = await createPaymentHeader(signer, x402Version, selected);
    const decoded = safeBase64Decode(header);
    return JSON.parse(decoded) as PaymentPayload;
  }
}
