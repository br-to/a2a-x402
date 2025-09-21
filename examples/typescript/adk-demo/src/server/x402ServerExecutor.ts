import type {
  AgentExecutor,
  ExecutionEventBus,
  RequestContext
} from "@a2a-js/sdk/server";
import type {
  Message,
  Task,
  TaskStatusUpdateEvent
} from "@a2a-js/sdk";
import type {
  PaymentPayload,
  PaymentRequirements,
  SettleResponse,
  VerifyResponse
} from "x402/types";

import { PaymentStatus } from "../shared/x402Types.js";
import { X402Utils, type X402PaymentRequiredResponse } from "../shared/x402Utils.js";
import { X402PaymentRequiredException } from "./errors.js";

export abstract class X402ServerExecutor implements AgentExecutor {
  private static readonly paymentRequirementsStore = new Map<
    string,
    PaymentRequirements[]
  >();

  protected readonly utils = new X402Utils();

  constructor(private readonly delegate: AgentExecutor) {}

  abstract verifyPayment(
    payload: PaymentPayload,
    requirements: PaymentRequirements
  ): Promise<VerifyResponse>;

  abstract settlePayment(
    payload: PaymentPayload,
    requirements: PaymentRequirements
  ): Promise<SettleResponse>;

  async execute(context: RequestContext, eventBus: ExecutionEventBus): Promise<void> {
    const task = context.task ?? this.createTaskFromContext(context);

    const paymentStatusFromMessage = this.utils.getPaymentStatusFromMessage(
      context.userMessage
    );

    if (paymentStatusFromMessage === PaymentStatus.PAYMENT_SUBMITTED) {
      await this.processPaidRequest(task, context, eventBus);
      return;
    }

    try {
      await this.delegate.execute(context, eventBus);
    } catch (error) {
      if (error instanceof X402PaymentRequiredException) {
        await this.handlePaymentRequired(error, task, context, eventBus);
        return;
      }
      throw error;
    }
  }

  async cancelTask(taskId: string, _eventBus: ExecutionEventBus): Promise<void> {
    void taskId;
    throw new Error("Task cancellation is not supported in this demo.");
  }

  private createTaskFromContext(context: RequestContext): Task {
    const message = this.utils.createTextMessage(
      "Processing request...",
      context.contextId,
      context.taskId
    );

    return {
      kind: "task",
      id: context.taskId,
      contextId: context.contextId,
      status: {
        state: "working",
        message
      },
      history: [],
      metadata: {}
    };
  }

  private async processPaidRequest(
    task: Task,
    context: RequestContext,
    eventBus: ExecutionEventBus
  ): Promise<void> {
    const paymentPayload =
      this.utils.getPaymentPayload(task) ??
      this.utils.getPaymentPayloadFromMessage(context.userMessage);

    if (!paymentPayload) {
      await this.failPayment(task, "missing_payload", eventBus, "Missing payment payload");
      return;
    }

    const requirements = this.extractRequirements(task);
    if (!requirements) {
      await this.failPayment(
        task,
        "missing_requirements",
        eventBus,
        "Missing payment requirements"
      );
      return;
    }

    try {
      const verifyResponse = await this.verifyPayment(paymentPayload, requirements);
      if (!verifyResponse.isValid) {
        await this.failPayment(
          task,
          verifyResponse.invalidReason ?? "invalid_payment",
          eventBus,
          "Payment verification failed"
        );
        return;
      }
    } catch (error) {
      await this.failPayment(task, "verification_error", eventBus, String(error));
      return;
    }

    this.utils.recordPaymentVerified(task);

    let settleResponse: SettleResponse;
    try {
      settleResponse = await this.settlePayment(paymentPayload, requirements);
    } catch (error) {
      await this.failPayment(task, "settlement_error", eventBus, String(error));
      return;
    }

    if (!settleResponse.success) {
      await this.failPayment(
        task,
        settleResponse.errorReason ?? "settlement_failed",
        eventBus,
        "Payment could not be settled"
      );
      return;
    }

    this.utils.recordPaymentSuccess(task, settleResponse);
    X402ServerExecutor.paymentRequirementsStore.delete(task.id);

    const productName = this.getStoredProductName(task) ?? "the item";
    const successMessage = this.utils.createTextMessage(
      `Payment successful! Your purchase of ${productName} is confirmed.`,
      task.contextId,
      task.id
    );
    successMessage.metadata = successMessage.metadata ?? {};
    successMessage.metadata[this.utils.STATUS_KEY] = PaymentStatus.PAYMENT_COMPLETED;
    successMessage.metadata[this.utils.RECEIPTS_KEY] =
      task.metadata?.[this.utils.RECEIPTS_KEY];

    this.publishTask(task, eventBus, false);
    eventBus.publish(successMessage);
    eventBus.finished();
  }

  private extractRequirements(task: Task): PaymentRequirements | undefined {
    const stored = X402ServerExecutor.paymentRequirementsStore.get(task.id);
    if (!stored || stored.length === 0) {
      return undefined;
    }

    const payload = this.utils.getPaymentPayload(task);
    if (!payload) {
      return stored[0];
    }

    return stored.find(
      (option) => option.scheme === payload.scheme && option.network === payload.network
    );
  }

  private async handlePaymentRequired(
    exception: X402PaymentRequiredException,
    task: Task,
    context: RequestContext,
    eventBus: ExecutionEventBus
  ): Promise<void> {
    const accepts = exception.getAcceptsArray();
    const paymentRequired: X402PaymentRequiredResponse = {
      x402Version: 1,
      accepts,
      error: exception.message
    };

    if (!task.metadata) {
      task.metadata = {};
    }
    task.metadata.productName = exception.productName;

    X402ServerExecutor.paymentRequirementsStore.set(task.id, accepts);

    this.utils.createPaymentRequiredTask(task, paymentRequired);
    this.publishTask(task, eventBus, true);
  }

  private async failPayment(
    task: Task,
    errorCode: string,
    eventBus: ExecutionEventBus,
    errorMessage: string
  ): Promise<void> {
    this.utils.recordPaymentFailure(task, errorCode);
    X402ServerExecutor.paymentRequirementsStore.delete(task.id);

    const message = this.utils.createTextMessage(
      `Payment failed: ${errorMessage}`,
      task.contextId,
      task.id
    );
    message.metadata = message.metadata ?? {};
    message.metadata[this.utils.STATUS_KEY] = PaymentStatus.PAYMENT_FAILED;
    message.metadata[this.utils.ERROR_KEY] = errorCode;

    this.publishTask(task, eventBus, false);
    eventBus.publish(message);
    eventBus.finished();
  }

  private publishTask(
    task: Task,
    eventBus: ExecutionEventBus,
    final: boolean
  ): void {
    eventBus.publish(task);

    const statusUpdate: TaskStatusUpdateEvent = {
      kind: "status-update",
      taskId: task.id,
      contextId: task.contextId,
      status: task.status ?? { state: "working" },
      final
    };
    eventBus.publish(statusUpdate);

    if (final) {
      eventBus.finished();
    }
  }

  private getStoredProductName(task: Task): string | undefined {
    if (task.metadata && typeof task.metadata.productName === "string") {
      return task.metadata.productName;
    }
    return undefined;
  }
}
