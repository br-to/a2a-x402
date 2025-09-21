import type { AgentExecutor } from "@a2a-js/sdk/server";
import type {
  PaymentPayload,
  PaymentRequirements,
  SettleResponse,
  VerifyResponse
} from "x402/types";

import { MockFacilitator } from "./mockFacilitator.js";
import { X402ServerExecutor } from "./x402ServerExecutor.js";

export class X402MerchantExecutor extends X402ServerExecutor {
  private readonly facilitator = new MockFacilitator();

  constructor(delegate: AgentExecutor) {
    super(delegate);
  }

  override verifyPayment(
    payload: PaymentPayload,
    requirements: PaymentRequirements
  ): Promise<VerifyResponse> {
    return this.facilitator.verify(payload, requirements);
  }

  override settlePayment(
    payload: PaymentPayload,
    requirements: PaymentRequirements
  ): Promise<SettleResponse> {
    return this.facilitator.settle(payload, requirements);
  }
}
