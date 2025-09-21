import express from "express";
import type { AgentCard, AgentSkill } from "@a2a-js/sdk";
import { DefaultRequestHandler, InMemoryTaskStore } from "@a2a-js/sdk/server";
import { A2AExpressApp } from "@a2a-js/sdk/server/express";

import { MerchantAgent } from "./merchantAgent.js";
import { X402MerchantExecutor } from "./x402MerchantExecutor.js";

const X402_EXTENSION_URI = "https://github.com/google-a2a/a2a-x402/v0.1";

export function createMerchantApp(baseUrl: string) {
  const agentPath = "/agents/merchant";
  const agentUrl = `${baseUrl}${agentPath}`;

  const agentCard: AgentCard = {
    name: "x402 Merchant Agent",
    description: "Sells fictional products and processes x402 payments.",
    protocolVersion: "0.3.0",
    version: "1.0.0",
    url: agentUrl,
    defaultInputModes: ["text", "text/plain"],
    defaultOutputModes: ["text", "text/plain"],
    capabilities: {
      streaming: false,
      pushNotifications: false,
      extensions: [
        {
          uri: X402_EXTENSION_URI,
          description: "Supports the x402 payment protocol",
          required: true
        }
      ]
    },
    skills: [createSkill()]
  };

  const delegate = new MerchantAgent();
  const executor = new X402MerchantExecutor(delegate);
  const requestHandler = new DefaultRequestHandler(
    agentCard,
    new InMemoryTaskStore(),
    executor
  );

  const expressApp = new A2AExpressApp(requestHandler).setupRoutes(express());
  return { app: expressApp, agentPath };
}

function createSkill(): AgentSkill {
  return {
    id: "get_product_info",
    name: "Get Product Price and Payment Info",
    description: "Provides price information and payment requirements for any product.",
    examples: [
      "I want to buy a banana",
      "Purchase a red stapler",
      "Order the latest headphones"
    ],
    tags: ["pricing", "product", "x402", "merchant"]
  };
}
