import type {
  AgentExecutor,
  ExecutionEventBus,
  RequestContext
} from "@a2a-js/sdk/server";
import type { Message } from "@a2a-js/sdk";
import { createHash } from "crypto";
import { v4 as uuidv4 } from "uuid";
import type { PaymentRequirements } from "x402/types";

import { extractText } from "../shared/x402Utils.js";
import { X402PaymentRequiredException } from "./errors.js";

const DEFAULT_WALLET = "0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B";

export class MerchantAgent implements AgentExecutor {
  constructor(private readonly walletAddress: string = DEFAULT_WALLET) {}

  async execute(context: RequestContext, eventBus: ExecutionEventBus): Promise<void> {
    const userText = extractText(context.userMessage.parts).trim();

    if (!userText) {
      eventBus.publish(this.buildMessage("Please provide a product to purchase.", context));
      eventBus.finished();
      return;
    }

    const productName = this.extractProductName(userText);

    if (!productName) {
      eventBus.publish(this.buildMessage("I can help when you tell me what you want to buy!", context));
      eventBus.finished();
      return;
    }

    const price = this.getProductPrice(productName);
    const requirements: PaymentRequirements = {
      scheme: "exact",
      network: "base-sepolia",
      asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
      payTo: this.walletAddress,
      maxAmountRequired: price,
      description: `Payment for: ${productName}`,
      resource: `https://example.com/product/${encodeURIComponent(productName)}`,
      mimeType: "application/json",
      maxTimeoutSeconds: 1200,
      extra: {
        name: "USDC",
        version: "2",
        product: {
          sku: `${productName}_sku`,
          name: productName,
          version: "1"
        }
      }
    };

    throw new X402PaymentRequiredException(productName, [requirements]);
  }

  async cancelTask(taskId: string, _eventBus: ExecutionEventBus): Promise<void> {
    void taskId;
    throw new Error("Task cancellation is not supported in this demo.");
  }

  private extractProductName(text: string): string | undefined {
    const normalized = text.toLowerCase();
    if (normalized.includes("sign_and_send_payment")) {
      return undefined;
    }

    const buyPatterns = [/buy\s+(.*)/i, /purchase\s+(.*)/i, /order\s+(.*)/i];
    for (const pattern of buyPatterns) {
      const match = pattern.exec(text);
      if (match && match[1]) {
        return match[1].replace(/[^a-z0-9\s]/gi, "").trim() || undefined;
      }
    }
    return text;
  }

  private getProductPrice(product: string): string {
    const hash = createHash("sha256").update(product.toLowerCase()).digest("hex");
    const value = (BigInt(`0x${hash}`) % BigInt(99900001)) + BigInt(100000);
    return value.toString();
  }

  private buildMessage(text: string, context: RequestContext): Message {
    return {
      kind: "message",
      role: "agent",
      messageId: uuidv4(),
      contextId: context.contextId,
      taskId: context.taskId,
      parts: [
        {
          kind: "text",
          text
        }
      ]
    };
  }
}
