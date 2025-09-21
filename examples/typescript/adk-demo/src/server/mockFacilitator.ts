import { randomBytes } from "crypto";
import type {
  PaymentPayload,
  PaymentRequirements,
  SettleResponse,
  VerifyResponse
} from "x402/types";

export class MockFacilitator {
  async verify(
    payload: PaymentPayload,
    _requirements: PaymentRequirements
  ): Promise<VerifyResponse> {
    const payer = this.extractPayer(payload);
    return {
      isValid: true,
      payer
    };
  }

  async settle(
    payload: PaymentPayload,
    requirements: PaymentRequirements
  ): Promise<SettleResponse> {
    const payer = this.extractPayer(payload);
    const txHash = `0x${randomBytes(32).toString("hex")}`;
    return {
      success: true,
      network: requirements.network,
      transaction: txHash,
      payer
    };
  }

  private extractPayer(payload: PaymentPayload): string | undefined {
    if (payload.payload && "authorization" in payload.payload) {
      const authorization = payload.payload.authorization as {
        from?: string;
      };
      return authorization.from;
    }
    return undefined;
  }
}
