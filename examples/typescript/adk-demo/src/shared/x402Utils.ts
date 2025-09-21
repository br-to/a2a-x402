import type { Message, Part, Task } from "@a2a-js/sdk";
import { v4 as uuidv4 } from "uuid";
import type {
  PaymentPayload,
  PaymentRequirements,
  SettleResponse
} from "x402/types";

import { PaymentStatus, x402Metadata } from "./x402Types.js";

export interface X402PaymentRequiredResponse {
  x402Version: number;
  accepts: PaymentRequirements[];
  error?: string;
}

function ensureMessageMetadata(message: Message): Record<string, unknown> {
  if (!message.metadata) {
    message.metadata = {};
  }
  return message.metadata as Record<string, unknown>;
}

function ensureTaskStatusMessage(task: Task): Message {
  if (!task.status) {
    task.status = { state: "working" };
  }

  if (!task.status.message) {
    task.status.message = {
      kind: "message",
      role: "agent",
      messageId: `${task.id}-status`,
      contextId: task.contextId,
      taskId: task.id,
      parts: [
        {
          kind: "text",
          text: "Payment is required for this service."
        }
      ]
    };
  }

  if (!task.status.message.contextId) {
    task.status.message.contextId = task.contextId;
  }
  if (!task.status.message.taskId) {
    task.status.message.taskId = task.id;
  }

  ensureMessageMetadata(task.status.message);
  return task.status.message;
}

export class X402Utils {
  readonly STATUS_KEY = x402Metadata.STATUS_KEY;
  readonly REQUIRED_KEY = x402Metadata.REQUIRED_KEY;
  readonly PAYLOAD_KEY = x402Metadata.PAYLOAD_KEY;
  readonly RECEIPTS_KEY = x402Metadata.RECEIPTS_KEY;
  readonly ERROR_KEY = x402Metadata.ERROR_KEY;

  getPaymentStatusFromMessage(message?: Message | null): PaymentStatus | undefined {
    if (!message || !message.metadata) {
      return undefined;
    }

    const statusValue = (message.metadata as Record<string, unknown>)[
      this.STATUS_KEY
    ];

    if (typeof statusValue === "string") {
      if (Object.values(PaymentStatus).includes(statusValue as PaymentStatus)) {
        return statusValue as PaymentStatus;
      }
    }
    return undefined;
  }

  getPaymentStatusFromTask(task?: Task | null): PaymentStatus | undefined {
    if (!task || !task.status) {
      return undefined;
    }

    return this.getPaymentStatusFromMessage(task.status.message ?? undefined);
  }

  getPaymentStatus(task: Task): PaymentStatus | undefined {
    return this.getPaymentStatusFromTask(task);
  }

  getPaymentRequirementsFromMessage(
    message?: Message | null
  ): X402PaymentRequiredResponse | undefined {
    if (!message || !message.metadata) {
      return undefined;
    }

    const required = (message.metadata as Record<string, unknown>)[
      this.REQUIRED_KEY
    ];

    if (required && typeof required === "object") {
      const candidate = required as X402PaymentRequiredResponse;
      if (Array.isArray(candidate.accepts)) {
        return candidate;
      }
    }

    return undefined;
  }

  getPaymentRequirementsFromTask(
    task?: Task | null
  ): X402PaymentRequiredResponse | undefined {
    if (!task?.status) {
      return undefined;
    }

    return this.getPaymentRequirementsFromMessage(task.status.message ?? undefined);
  }

  getPaymentRequirements(task: Task): X402PaymentRequiredResponse | undefined {
    return this.getPaymentRequirementsFromTask(task);
  }

  getPaymentPayloadFromMessage(message?: Message | null): PaymentPayload | undefined {
    if (!message?.metadata) {
      return undefined;
    }

    const payload = (message.metadata as Record<string, unknown>)[
      this.PAYLOAD_KEY
    ];

    if (payload && typeof payload === "object") {
      return payload as PaymentPayload;
    }

    return undefined;
  }

  getPaymentPayloadFromTask(task?: Task | null): PaymentPayload | undefined {
    if (!task?.status) {
      return undefined;
    }

    return this.getPaymentPayloadFromMessage(task.status.message ?? undefined);
  }

  getPaymentPayload(task: Task): PaymentPayload | undefined {
    return this.getPaymentPayloadFromTask(task);
  }

  createPaymentRequiredTask(
    task: Task,
    paymentRequired: X402PaymentRequiredResponse
  ): Task {
    if (!task.status) {
      task.status = { state: "input-required" };
    } else {
      task.status.state = "input-required";
    }

    const statusMessage = ensureTaskStatusMessage(task);
    const metadata = ensureMessageMetadata(statusMessage);
    metadata[this.STATUS_KEY] = PaymentStatus.PAYMENT_REQUIRED;
    metadata[this.REQUIRED_KEY] = paymentRequired;

    if (!task.metadata) {
      task.metadata = {};
    }

    task.metadata[this.REQUIRED_KEY] = paymentRequired;
    return task;
  }

  recordPaymentVerified(task: Task): Task {
    const statusMessage = ensureTaskStatusMessage(task);
    const metadata = ensureMessageMetadata(statusMessage);
    metadata[this.STATUS_KEY] = PaymentStatus.PAYMENT_VERIFIED;

    if (!task.metadata) {
      task.metadata = {};
    }
    task.metadata[this.STATUS_KEY] = PaymentStatus.PAYMENT_VERIFIED;
    return task;
  }

  recordPaymentSuccess(task: Task, receipt: SettleResponse): Task {
    const statusMessage = ensureTaskStatusMessage(task);
    const metadata = ensureMessageMetadata(statusMessage);
    metadata[this.STATUS_KEY] = PaymentStatus.PAYMENT_COMPLETED;

    if (!task.metadata) {
      task.metadata = {};
    }

    const receipts = (task.metadata[this.RECEIPTS_KEY] as SettleResponse[]) || [];
    receipts.push(receipt);
    task.metadata[this.RECEIPTS_KEY] = receipts;
    task.status = task.status ?? { state: "completed" };
    task.status.state = "completed";

    statusMessage.parts = [
      {
        kind: "text",
        text: "Payment successful!"
      }
    ];

    return task;
  }

  recordPaymentFailure(
    task: Task,
    errorCode: string,
    response?: SettleResponse
  ): Task {
    const statusMessage = ensureTaskStatusMessage(task);
    const metadata = ensureMessageMetadata(statusMessage);
    metadata[this.STATUS_KEY] = PaymentStatus.PAYMENT_FAILED;
    metadata[this.ERROR_KEY] = errorCode;

    if (!task.metadata) {
      task.metadata = {};
    }
    task.metadata[this.STATUS_KEY] = PaymentStatus.PAYMENT_FAILED;
    task.metadata[this.ERROR_KEY] = errorCode;

    if (response) {
      const receipts = (task.metadata[this.RECEIPTS_KEY] as SettleResponse[]) || [];
      receipts.push(response);
      task.metadata[this.RECEIPTS_KEY] = receipts;
    }

    task.status = task.status ?? { state: "failed" };
    task.status.state = "failed";

    statusMessage.parts = [
      {
        kind: "text",
        text: "Payment failed."
      }
    ];

    return task;
  }

  createTextMessage(text: string, contextId?: string, taskId?: string): Message {
    return {
      kind: "message",
      role: "agent",
      messageId: uuidv4(),
      contextId,
      taskId,
      parts: [
        {
          kind: "text",
          text
        }
      ]
    };
  }
}

export function extractText(parts: Part[]): string {
  for (const part of parts) {
    if (part.kind === "text" && typeof part.text === "string") {
      return part.text;
    }
  }
  return "";
}
