# ADK x402 Payment Protocol Demo (TypeScript)

This directory contains a TypeScript port of the Python demo located at
`examples/python/adk-demo`. It showcases the same end-to-end x402 payment
experience using the official A2A JavaScript SDK and the x402 TypeScript
implementation.

The project consists of two parts:

1. **Merchant server** – an Express application that exposes an A2A compliant
   merchant agent protected by the x402 payment protocol.
2. **Client agent** – a command-line orchestrator that discovers the merchant,
   requests a price, signs the payment with a mock wallet, and completes the
   purchase.

## Prerequisites

- Node.js 18+
- `npm`

## Installation

From the root of the repository run:

```bash
npm install --prefix examples/typescript/adk-demo
```

This installs the TypeScript dependencies, the A2A SDK, and the x402 tooling.

## Running the merchant server

```bash
npm run --prefix examples/typescript/adk-demo server
```

Environment variables:

- `HOST` (default `localhost`)
- `PORT` (default `10000`)

The server prints the agent URL and the well-known card location. By default the
merchant card is available at:
`http://localhost:10000/agents/merchant/.well-known/agent-card.json`.

## Running the client

```bash
npm run --prefix examples/typescript/adk-demo client
```

Environment variables:

- `MERCHANT_AGENT_URLS` – comma-separated list of agent card URLs. Defaults to
  the local merchant server.

The client provides a simple REPL:

- Type regular text (e.g. `I want to buy a banana`) to talk to the merchant.
- Type `agents` to list discovered merchants.
- Type `use <name>` to switch merchants when multiple are configured.
- Type `sign_and_send_payment` after approving the prompt to submit the
  signature.
- Type `exit` to quit.

## Architecture highlights

- Uses `@a2a-js/sdk` to expose and consume A2A agents.
- Leverages the `x402` TypeScript package to sign, verify, and settle payments.
- Implements the same payment state handling as the Python demo through the
  shared `X402Utils` utilities.
- Includes a `MockLocalWallet` (for signing) and a `MockFacilitator`
  (for verification & settlement) so that the flow runs entirely locally.
