import type {
  AgentCard,
  Message,
  MessageSendParams,
  SendMessageResponse,
  Task
} from "@a2a-js/sdk";
import { A2AClient } from "@a2a-js/sdk/client";

export class RemoteAgentConnection {
  private constructor(
    private readonly client: A2AClient,
    public readonly card: AgentCard
  ) {}

  static async fromAgentCardUrl(agentCardUrl: string): Promise<RemoteAgentConnection> {
    const client = await A2AClient.fromCardUrl(agentCardUrl);
    const card = await client.getAgentCard();
    return new RemoteAgentConnection(client, card);
  }

  async sendMessage(params: MessageSendParams): Promise<Message | Task> {
    const response: SendMessageResponse = await this.client.sendMessage(params);

    if ("error" in response) {
      throw new Error(
        `Remote agent responded with error: ${response.error.message} (code ${response.error.code})`
      );
    }

    return response.result as Message | Task;
  }
}
