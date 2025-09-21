# ADK x402 支払いプロトコルデモ (TypeScript)

このディレクトリには、`examples/python/adk-demo` にある Python 製デモを
TypeScript に移植したものが含まれています。公式の A2A JavaScript SDK と
x402 の TypeScript 実装を利用し、同じエンドツーエンドの x402 決済体験を
再現します。

プロジェクトは次の 2 つの構成要素から成ります。

1. **マーチャントサーバー** – x402 支払いプロトコルで保護された A2A 準拠の
   マーチャントエージェントを公開する Express アプリケーション。
2. **クライアントエージェント** – マーチャントの探索、価格の取得、モック
   ウォレットによる署名、購入完了までを指揮するコマンドライン
   オーケストレーター。

## 前提条件

- Node.js 18 以上
- `npm`

## インストール

リポジトリのルートで次を実行します。

```bash
npm install --prefix examples/typescript/adk-demo
```

これにより TypeScript の依存関係、A2A SDK、x402 ツール群がインストールされます。

## マーチャントサーバーの起動

```bash
npm run --prefix examples/typescript/adk-demo server
```

利用可能な環境変数:

- `HOST` (既定値 `localhost`)
- `PORT` (既定値 `10000`)

サーバーはエージェント URL と well-known カードの場所を出力します。既定では
マーチャントカードは次の URL で参照できます。
`http://localhost:10000/agents/merchant/.well-known/agent-card.json`

## クライアントの起動

```bash
npm run --prefix examples/typescript/adk-demo client
```

利用可能な環境変数:

- `MERCHANT_AGENT_URLS` – カンマ区切りのエージェントカード URL リスト。
  既定ではローカルのマーチャントサーバーを指します。

クライアントはシンプルな REPL を提供します。

- マーチャントと会話するには、通常のテキスト (例: `I want to buy a banana`)
  を入力します。
- 発見済みのマーチャントを表示するには `agents` と入力します。
- 複数のマーチャントが設定されている場合は `use <name>` と入力して切り替えます。
- プロンプトを承認した後に `sign_and_send_payment` と入力し、署名を送信します。
- 終了するには `exit` と入力します。

## アーキテクチャのポイント

- A2A エージェントの公開と利用に `@a2a-js/sdk` を使用しています。
- 支払いの署名・検証・決済に `x402` TypeScript パッケージを活用しています。
- 共有ユーティリティ `X402Utils` により、Python デモと同じ決済状態管理を
  実装しています。
- フロー全体をローカルで完結させるため、署名用の `MockLocalWallet` と
  検証・決済用の `MockFacilitator` を含んでいます。
