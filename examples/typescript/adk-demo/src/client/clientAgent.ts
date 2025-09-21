import type { Message, MessageSendParams, Task } from "@a2a-js/sdk";
import { v4 as uuidv4 } from "uuid";

import { PaymentStatus } from "../shared/x402Types.js";
import { X402Utils, extractText } from "../shared/x402Utils.js";
import type { Wallet } from "./wallet.js";
import { RemoteAgentConnection } from "./remoteAgentConnection.js";

interface ClientState {
  contextId?: string;
  purchaseTask?: Task;
  lastContactedAgent?: string;
}

export class ClientAgent {
  private readonly utils = new X402Utils();
  private readonly connections = new Map<string, RemoteAgentConnection>();
  private readonly state: ClientState = {};

  constructor(
    private readonly agentUrls: string[],
    private readonly wallet: Wallet
  ) {}

  async initialize(): Promise<void> {
    for (const url of this.agentUrls) {
      const connection = await RemoteAgentConnection.fromAgentCardUrl(url);
      this.connections.set(connection.card.name, connection);
    }
  }

  listRemoteAgents(): { name: string; description: string }[] {
    return Array.from(this.connections.values()).map((conn) => ({
      name: conn.card.name,
      description: conn.card.description ?? "No description provided"
    }));
  }

  async sendMessage(agentName: string, text: string): Promise<string> {
    const connection = this.connections.get(agentName);
    if (!connection) {
      throw new Error(`Unknown agent '${agentName}'.`);
    }

    const params = await this.buildMessageParams(text);
    let result: Message | Task;

    try {
      result = await connection.sendMessage(params);
    } catch (error) {
      return `Failed to contact ${agentName}: ${String(error)}`;
    }

    if ((result as Message).kind === "message") {
      const message = result as Message;
      this.updateStateFromMessage(message, agentName);
      return extractText(message.parts) || "Received an empty response.";
    }

    const task = result as Task;
    this.updateStateFromTask(task, agentName);
    return this.handleTaskResponse(task);
  }

  private async buildMessageParams(text: string): Promise<MessageSendParams> {
    let taskId: string | undefined;
    if (text === "sign_and_send_payment") {
      if (!this.state.purchaseTask) {
        throw new Error(
          "No pending payment found. Ask the merchant about a product first."
        );
      }
      taskId = this.state.purchaseTask.id;
    }

    const metadata: Record<string, unknown> = {};

    if (text === "sign_and_send_payment") {
      const purchaseTask = this.state.purchaseTask as Task;
      const requirements = this.utils.getPaymentRequirements(purchaseTask);
      if (!requirements) {
        throw new Error("The merchant did not provide payment requirements.");
      }

      const payload = await this.wallet.signPayment(requirements);
      metadata[this.utils.PAYLOAD_KEY] = payload;
      metadata[this.utils.STATUS_KEY] = PaymentStatus.PAYMENT_SUBMITTED;
      text = "send_signed_payment_payload";
    }

    return {
      message: {
        kind: "message",
        role: "user",
        messageId: uuidv4(),
        parts: [
          {
            kind: "text",
            text
          }
        ],
        contextId: this.state.contextId,
        taskId,
        metadata: Object.keys(metadata).length ? metadata : undefined
      }
    };
  }

  private updateStateFromMessage(message: Message, agentName: string): void {
    this.state.contextId = message.contextId ?? this.state.contextId;
    this.state.lastContactedAgent = agentName;
    const status = this.utils.getPaymentStatusFromMessage(message);
    if (status === PaymentStatus.PAYMENT_COMPLETED || status === PaymentStatus.PAYMENT_FAILED) {
      this.state.purchaseTask = undefined;
    }
  }

  private updateStateFromTask(task: Task, agentName: string): void {
    this.state.contextId = task.contextId;
    this.state.lastContactedAgent = agentName;
    if (task.status?.state === "input-required") {
      this.state.purchaseTask = task;
    } else if (task.status?.state === "completed" || task.status?.state === "failed") {
      this.state.purchaseTask = undefined;
    }
  }

  private handleTaskResponse(task: Task): string {
    if (!task.status) {
      return "Received a task update with no status.";
    }

    if (task.status.state === "input-required") {
      return this.formatPaymentPrompt(task);
    }

    const paymentStatus = this.utils.getPaymentStatus(task);
    if (paymentStatus === PaymentStatus.PAYMENT_COMPLETED) {
      const message = task.status.message;
      if (message) {
        return extractText(message.parts) || "Payment completed.";
      }
      return "Payment completed.";
    }

    if (paymentStatus === PaymentStatus.PAYMENT_FAILED) {
      const error = task.metadata?.[this.utils.ERROR_KEY];
      return `Payment failed${error ? `: ${error}` : "."}`;
    }

    if (task.status.message) {
      return extractText(task.status.message.parts) || `Task status: ${task.status.state}`;
    }

    return `Task status: ${task.status.state}`;
  }

  private formatPaymentPrompt(task: Task): string {
    const requirements = this.utils.getPaymentRequirements(task);
    if (!requirements || requirements.accepts.length === 0) {
      return "The merchant requested payment but did not include details.";
    }

    const option = requirements.accepts[0];
    const amount = option.maxAmountRequired;
    const currency = option.extra?.name ?? "TOKEN";
    const productName = option.extra?.product?.name ?? "the item";

    return `The merchant is requesting ${amount} ${currency} for '${productName}'. Approve payment?`;
  }
}
