import { config } from "dotenv";
import readline from "readline/promises";
import { stdin as input, stdout as output } from "process";

import { ClientAgent } from "./clientAgent.js";
import { MockLocalWallet } from "./wallet.js";

config();

async function main(): Promise<void> {
  const agentUrls = process.env.MERCHANT_AGENT_URLS
    ? process.env.MERCHANT_AGENT_URLS.split(",").map((url) => url.trim()).filter(Boolean)
    : ["http://localhost:10000/agents/merchant/.well-known/agent-card.json"];

  const agent = new ClientAgent(agentUrls, new MockLocalWallet());
  await agent.initialize();

  const availableAgents: Array<{ name: string; description: string }> = agent.listRemoteAgents();
  if (availableAgents.length === 0) {
    console.error("No remote agents discovered. Check MERCHANT_AGENT_URLS.");
    return;
  }

  let currentAgent = availableAgents[0]?.name;

  console.log("🤖 Client agent ready! Type 'agents' to list merchants, 'use <name>' to switch, or 'exit' to quit.");
  console.log(`Defaulting to agent: ${currentAgent}`);

  const rl = readline.createInterface({ input, output });

  while (true) {
    const prompt = currentAgent ? `[${currentAgent}]> ` : "> ";
    const line = await rl.question(prompt);
    const trimmed = line.trim();

    if (!trimmed) {
      continue;
    }

    if (trimmed.toLowerCase() === "exit") {
      break;
    }

    if (trimmed.toLowerCase() === "agents") {
      console.log("Available agents:");
      for (const info of availableAgents) {
        console.log(` - ${info.name}: ${info.description}`);
      }
      continue;
    }

    if (trimmed.toLowerCase().startsWith("use ")) {
      const requested = trimmed.slice(4).trim();
      const found = availableAgents.find((info) => info.name.toLowerCase() === requested.toLowerCase());
      if (!found) {
        console.log(`Agent '${requested}' not found. Type 'agents' to see options.`);
        continue;
      }
      currentAgent = found.name;
      console.log(`Switched to agent '${currentAgent}'.`);
      continue;
    }

    if (!currentAgent) {
      console.log("Select an agent with 'use <name>' before sending a message.");
      continue;
    }

    try {
      const response = await agent.sendMessage(currentAgent, trimmed);
      console.log(response);
    } catch (error) {
      console.error(`Error: ${String(error)}`);
    }
  }

  rl.close();
  console.log("Goodbye!");
}

main().catch((error) => {
  console.error("Client agent failed:", error);
  process.exitCode = 1;
});
