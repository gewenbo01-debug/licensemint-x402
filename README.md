# LicenseMint x402

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-gewenbo01-debug-licensemint-x402-7d38c762/badge.svg)](https://www.tensorblock.co/mcp/servers/github-gewenbo01-debug-licensemint-x402-7d38c762)

Zero-database Ed25519 offline-verifiable software license key engine, Gumroad/LemonSqueezy/Keygen.sh fee calculator & 10-rule licensing security firewall via Base USDC x402 (`$0.002–$0.003`), Streamable HTTP MCP, and zero-network CLI.

## Endpoints & Tools

- **Live Web & Calculator:** [licensemint.psyverse.fun](https://licensemint.psyverse.fun)
- **Remote MCP:** `https://licensemint.psyverse.fun/mcp`
- **Discovery:** `/.well-known/x402.json` · `/.well-known/mcp.json` · `/openapi.json` · `/llms.txt`
- **Paid x402 Base USDC:**
  - `POST /api/license/audit` (`$0.002`) — 10-rule licensing & token security firewall (`LIC-01`..`LIC-10`)
  - `POST /api/license/mint-signed` (`$0.003`) — Ed25519 keypair + signed `LM1.<payload>.<sig>` token + `<1ms` verifier snippet
  - `POST /api/license/verify` (`$0.002`) — `<1ms` offline verification + `productId` / `exp` / `machineId` / CRL checks
  - `GET /api/license/fixtures` (`$0.002`) — 4 calibrated licensing vulnerability & clean Ed25519 fixtures
- **Zero-Network CLI:**
  ```bash
  npx -y github:gewenbo01-debug/licensemint-x402 --mint --sample
  npx -y github:gewenbo01-debug/licensemint-x402 --audit --sample
  npx -y github:gewenbo01-debug/licensemint-x402 --tco --price 29 --sales 200
  ```

## Self-Host MIT Kit ($19) or All-102-Kit Bundle ($59)

Verify a `$19` USDC/USDT transfer on Base, Arbitrum, Polygon, Ethereum, or Optimism to `0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C` (`gewenbo.eth`), pay via [PayPal](https://paypal.me/gewenbo888/19) / [WeChat & Alipay](https://psyverse.fun/payment), or grab all 102 kits for `$59` at [sovereign-ai.psyverse.fun](https://sovereign-ai.psyverse.fun).
