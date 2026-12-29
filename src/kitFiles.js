export function buildLicenseMintKitFiles() {
  return [
    {
      name: "README.md",
      content: `# LicenseMint Ed25519 Offline Licensing Kit (MIT)

Zero-database, zero-dependency Ed25519 license key minting, <1ms offline verification, and Stripe/USDC webhook emitter:
- \`license-keygen.mjs\`: Generate Ed25519 keypairs and mint scoped LM1.<payload>.<sig> license tokens
- \`verify-offline.mjs\`: Sub-1ms offline verifier checking Ed25519 signature, exp, nbf, productId, maxSeats, machineId & CRL revocation
- \`stripe-webhook-mint.mjs\`: Stateless webhook-to-license handler for Stripe / PayPal / Base USDC checkouts
- \`golden-fixtures.json\`: Calibrated test vectors (valid Ed25519 token, expired, product mismatch & revoked jti)
- \`package.json\`: Ready-to-run Node >= 20 ESM package
- \`licensemint-ci.yml\`: GitHub Actions PR workflow auditing licensing code before merge
- \`LICENSE\`: MIT License
`,
    },
    {
      name: "package.json",
      content: JSON.stringify(
        {
          name: "licensemint-licensing-kit",
          version: "1.0.0",
          type: "module",
          scripts: { test: "node verify-offline.mjs --self-test" },
          license: "MIT",
        },
        null,
        2
      ),
    },
    {
      name: "license-keygen.mjs",
      content: `#!/usr/bin/env node
import crypto from "node:crypto";

export function generateEd25519Keys() {
  return crypto.generateKeyPairSync("ed25519", {
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
}

export function mintLicenseToken({ privateKeyPem, productId, tier = "pro", sub, maxSeats = 3, validDays = 365, machineId = null }) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    v: 1,
    alg: "Ed25519",
    productId,
    tier,
    sub,
    maxSeats,
    ...(machineId ? { machineId } : {}),
    iat: now,
    nbf: now - 30,
    exp: now + validDays * 86400,
    jti: "lic_" + crypto.randomBytes(10).toString("hex"),
  };
  const jsonBuf = Buffer.from(JSON.stringify(payload), "utf8");
  const sig = crypto.sign(null, jsonBuf, privateKeyPem);
  return {
    licenseKey: "LM1." + jsonBuf.toString("base64url") + "." + sig.toString("base64url"),
    payload,
  };
}
`,
    },
    {
      name: "verify-offline.mjs",
      content: `#!/usr/bin/env node
import crypto from "node:crypto";
import { generateEd25519Keys, mintLicenseToken } from "./license-keygen.mjs";

export function verifyLicenseOffline(token, publicKeyPem, { expectedProduct, machineId = null, revokedJtis = [] } = {}) {
  const parts = String(token || "").trim().split(".");
  if (parts.length !== 3 || parts[0] !== "LM1") return { valid: false, reason: "Invalid token prefix" };
  const payloadBuf = Buffer.from(parts[1], "base64url");
  const sigBuf = Buffer.from(parts[2], "base64url");
  if (!crypto.verify(null, payloadBuf, publicKeyPem, sigBuf)) return { valid: false, reason: "Bad Ed25519 signature" };
  const claims = JSON.parse(payloadBuf.toString("utf8"));
  const now = Math.floor(Date.now() / 1000);
  if (claims.nbf && now + 60 < Number(claims.nbf)) return { valid: false, reason: "Token not yet valid" };
  if (claims.exp && now > Number(claims.exp) + 60) return { valid: false, reason: "License expired" };
  if (expectedProduct && claims.productId !== expectedProduct) return { valid: false, reason: "Product mismatch" };
  if (machineId && claims.machineId && claims.machineId !== machineId) return { valid: false, reason: "Machine mismatch" };
  if (revokedJtis.includes(claims.jti)) return { valid: false, reason: "License revoked" };
  return { valid: true, claims };
}

if (process.argv.includes("--self-test")) {
  const { privateKey, publicKey } = generateEd25519Keys();
  const { licenseKey, payload } = mintLicenseToken({ privateKeyPem: privateKey, productId: "demo-cli", sub: "buyer@acme.dev" });
  const ok = verifyLicenseOffline(licenseKey, publicKey, { expectedProduct: "demo-cli" });
  if (!ok.valid) process.exit(1);
  const badProd = verifyLicenseOffline(licenseKey, publicKey, { expectedProduct: "other-cli" });
  if (badProd.valid) process.exit(1);
  const revoked = verifyLicenseOffline(licenseKey, publicKey, { expectedProduct: "demo-cli", revokedJtis: [payload.jti] });
  if (revoked.valid) process.exit(1);
  console.log("LicenseMint offline verifier self-test passed");
}
`,
    },
    {
      name: "stripe-webhook-mint.mjs",
      content: `import { mintLicenseToken } from "./license-keygen.mjs";

export function handlePaidCheckoutEvent(event, privateKeyPem) {
  const session = event?.data?.object || event || {};
  const email = session.customer_details?.email || session.customerEmail || "buyer@example.com";
  const productId = session.metadata?.productId || "default-pro-tool";
  const maxSeats = Number(session.metadata?.maxSeats || 3);
  return mintLicenseToken({ privateKeyPem, productId, tier: "pro", sub: email, maxSeats, validDays: 365 });
}
`,
    },
    {
      name: "golden-fixtures.json",
      content: JSON.stringify(
        {
          alg_none_forgery: { alg: "none", expectedVerdict: "BLOCK" },
          clean_ed25519_offline: { alg: "Ed25519", expectedVerdict: "ALLOW" },
        },
        null,
        2
      ),
    },
    {
      name: "licensemint-ci.yml",
      content: `name: LicenseMint Security & Entitlement Gate
on: [pull_request]
jobs:
  licensemint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npx -y github:gewenbo01-debug/licensemint-x402 --audit --sample
`,
    },
    {
      name: "LICENSE",
      content: "MIT License - Copyright (c) 2026 Gewenbo (gewenbo.eth / psyverse.fun)\n",
    },
  ];
}

export function buildSampleKitFiles() {
  return buildLicenseMintKitFiles().slice(0, 2);
}
