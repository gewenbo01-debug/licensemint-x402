import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  auditLicenseImplementation,
  calculateLicensingTco,
  generateLicenseFixtures,
  getSampleAudit,
  mintSignedLicense,
  validateLicenseInput,
  verifySignedLicense,
} from "../src/licenseEngine.js";
import { routeRequest } from "../src/router.js";
import { buildZipBuffer, evaluateTransferReceipt, signKitToken, verifyKitToken } from "../src/txVerifier.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// 1. Ed25519 mint & <1ms offline verification
const minted = mintSignedLicense({
  productId: "sovereign-cli-pro",
  tier: "pro",
  customer: "buyer@acme.dev",
  maxSeats: 3,
  validDays: 90,
  machineId: "sha256-mac-01",
});
assert.equal(minted.ok, true);
assert.ok(minted.licenseKey.startsWith("LM1."));
assert.ok(minted.publicKeyPem.includes("PUBLIC KEY"));

const verifiedOk = verifySignedLicense({
  licenseKey: minted.licenseKey,
  publicKeyPem: minted.publicKeyPem,
  expectedProduct: "sovereign-cli-pro",
  machineId: "sha256-mac-01",
});
assert.equal(verifiedOk.valid, true);
assert.equal(verifiedOk.claims.maxSeats, 3);

const wrongProd = verifySignedLicense({
  licenseKey: minted.licenseKey,
  publicKeyPem: minted.publicKeyPem,
  expectedProduct: "other-product",
});
assert.equal(wrongProd.valid, false);

const revoked = verifySignedLicense({
  licenseKey: minted.licenseKey,
  publicKeyPem: minted.publicKeyPem,
  expectedProduct: "sovereign-cli-pro",
  revokedJtis: [minted.payload.jti],
});
assert.equal(revoked.valid, false);

// 2. Deterministic 10-rule licensing audit & TCO calculator
const badAudit = getSampleAudit("unsigned_uuid_and_client_secret");
assert.equal(badAudit.verdict, "BLOCK");
assert.ok(badAudit.findings.some((f) => f.ruleId === "LIC-01"));
assert.ok(badAudit.findings.some((f) => f.ruleId === "LIC-02"));
assert.ok(badAudit.findings.some((f) => f.ruleId === "LIC-03"));

const fx = generateLicenseFixtures({ scenario: "all" });
assert.equal(fx.fixturesCount, 4);
const cleanAudit = auditLicenseImplementation({
  codeText: fx.fixtures.clean_ed25519_offline.codeText,
  token: fx.fixtures.clean_ed25519_offline.token,
});
assert.equal(cleanAudit.verdict, "ALLOW");
assert.equal(cleanAudit.riskScore, 0);

const tco = calculateLicensingTco({ priceUsd: 29, monthlySales: 200, activeMachines: 1200 });
assert.equal(tco.ok, true);
assert.ok(tco.annualSavingsVsGumroadWithStripeUsd > 4000);
assert.equal(validateLicenseInput({ codeText: "ok" }), null);

// 3. ZIP, HMAC & Multi-chain verification checks
const zipBuf = buildZipBuffer();
assert.equal(zipBuf.readUInt32LE(0), 0x04034b50);
const tok = signKitToken({ txHash: "0x" + "b".repeat(64), chain: "base", symbol: "USDC", amountUsd: 19 });
assert.equal(verifyKitToken(tok).valid, true);
assert.equal(verifyKitToken(tok + "x").valid, false);

const arbReceipt = {
  status: "0x1",
  logs: [
    {
      address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
      topics: [
        "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
        "0x" + "0".repeat(64),
        "0x000000000000000000000000240c74a953fc04fe8cd713c68b53e94d9b449f8c",
      ],
      data: "0x" + (19000000).toString(16).padStart(64, "0"),
    },
  ],
};
assert.equal(evaluateTransferReceipt({ receipt: arbReceipt, chainKey: "arbitrum", minUsd: 19 }).ok, true);

// 4. Live HTTP server + x402 402-first + MCP + CLI checks
const server = http.createServer((req, res) => routeRequest(req, res));
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

try {
  const homeRes = await fetch(`${baseUrl}/`);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes("dashboard.psyverse.fun/tracker.js"));

  const x402Res = await fetch(`${baseUrl}/api/license/audit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sample: true }),
  });
  assert.equal(x402Res.status, 402);
  assert.ok(x402Res.headers.get("payment-required"));

  const mint402 = await fetch(`${baseUrl}/api/license/mint-signed`, { method: "POST" });
  assert.equal(mint402.status, 402);

  const previewRes = await fetch(`${baseUrl}/api/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "mint", productId: "test-app" }),
  });
  assert.equal(previewRes.status, 200);
  const previewJson = await previewRes.json();
  assert.ok(previewJson.licenseKey.startsWith("LM1."));

  const mcpRes = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  assert.equal(mcpRes.status, 200);
  const mcpJson = await mcpRes.json();
  assert.equal(mcpJson.result.tools.length, 4);
  assert.ok(mcpJson.result.tools.every((t) => t.annotations?.readOnlyHint === true));

  const cliStdio = spawnSync(
    process.execPath,
    [path.join(ROOT, "bin/cli.mjs"), "--stdio"],
    {
      input: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }) + "\n",
      encoding: "utf8",
    }
  );
  assert.equal(cliStdio.status, 0);
  assert.ok(cliStdio.stdout.includes("mint_ed25519_license"));

  const cliAudit = spawnSync(
    process.execPath,
    [path.join(ROOT, "bin/cli.mjs"), "--audit", "--sample"],
    { encoding: "utf8" }
  );
  assert.equal(cliAudit.status, 1);
  assert.ok(cliAudit.stdout.includes("LIC-02"));

  console.log("All LicenseMint x402 tests passed!");
} finally {
  server.close();
}
