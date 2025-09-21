import { config } from "dotenv";

import { createMerchantApp } from "./routes.js";

config();

const host = process.env.HOST ?? "localhost";
const port = Number(process.env.PORT ?? "10000");
const baseUrl = `http://${host}:${port}`;

const { app, agentPath } = createMerchantApp(baseUrl);

app.listen(port, host, () => {
  console.log(`🚀 Merchant agent listening on ${baseUrl}${agentPath}`);
  console.log(`    Agent card available at ${baseUrl}${agentPath}/.well-known/agent-card.json`);
});
