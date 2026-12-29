import {
  BASE_USDC_ADDRESS,
  CANONICAL_URL,
  GITHUB_REPO_URL,
  HUB_URL,
  LICENSEMINT_GUIDES,
  PAYMENT_PORTAL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import { generateLicenseFixtures, getSampleAudit, getSampleMint, getSampleVerify } from "./licenseEngine.js";

function buildAccept(amountAtomic, description, resourceUrl) {
  return [
    {
      scheme: "exact",
      network: "eip155:8453",
      amount: String(amountAtomic),
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      maxTimeoutSeconds: 120,
      extra: {
        name: "USD Coin",
        version: "2",
        resource: resourceUrl,
        description,
      },
    },
  ];
}

export function buildX402Catalog(baseUrl = CANONICAL_URL) {
  const endpoints = [
    {
      method: "POST",
      url: `${baseUrl}/api/license/audit`,
      pricing: "$0.002 USDC (Base)",
      description:
        "10-rule licensing & entitlement security audit (alg:none, client HMAC secret, missing productId/exp/maxSeats/jti) ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.auditAtomic,
        "10-Rule Licensing & Token Security Audit ($0.002 Base USDC)",
        `${baseUrl}/api/license/audit`
      ),
    },
    {
      method: "POST",
      url: `${baseUrl}/api/license/mint-signed`,
      pricing: "$0.003 USDC (Base)",
      description:
        "Mint a zero-DB Ed25519 signed LM1 license key with scoped productId, tier, exp, maxSeats, jti & <1ms verifier snippet ($0.003 Base USDC)",
      accepts: buildAccept(
        PRICING.mintAtomic,
        "Ed25519 Offline License Key Mint & Verifier Emitter ($0.003 Base USDC)",
        `${baseUrl}/api/license/mint-signed`
      ),
    },
    {
      method: "POST",
      url: `${baseUrl}/api/license/verify`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Sub-1ms offline Ed25519 LM1 license verification checking signature, exp, nbf, productId, machineId & CRL revocation ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.verifyAtomic,
        "Ed25519 Offline License Key Verifier ($0.002 Base USDC)",
        `${baseUrl}/api/license/verify`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/license/fixtures`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Generate 4 calibrated licensing vulnerability & clean Ed25519 offline test fixtures ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.fixturesAtomic,
        "Calibrated Licensing & Ed25519 Test Fixtures ($0.002 Base USDC)",
        `${baseUrl}/api/license/fixtures`
      ),
    },
  ];

  return {
    version: "x402/2",
    x402Version: 2,
    service: `${SERVICE_NAME} — Zero-DB Ed25519 Offline License Key Engine & Fee Calculator`,
    payTo: PAY_TO_ADDRESS,
    network: "eip155:8453",
    sampleUrl: `${baseUrl}/api/sample/audit`,
    resources: endpoints.map((e) => e.url),
    accepts: endpoints[0].accepts,
    endpoints,
    discovery: {
      mcp: `${baseUrl}/mcp`,
      mcpManifest: `${baseUrl}/.well-known/mcp.json`,
      openapi: `${baseUrl}/openapi.json`,
      llms: `${baseUrl}/llms.txt`,
    },
    hub: HUB_URL,
  };
}

export function buildMcpManifest(baseUrl = CANONICAL_URL) {
  return {
    name: SERVICE_ID,
    displayName: SERVICE_NAME,
    version: SERVICE_VERSION,
    description:
      "Zero-DB Ed25519 offline license key mint, verifier, Gumroad/Keygen fee calculator & 10-rule licensing firewall via x402 ($0.002), Streamable HTTP MCP & CLI.",
    url: baseUrl,
    remotes: [{ type: "streamable-http", url: `${baseUrl}/mcp` }],
    x402: {
      network: "eip155:8453",
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      endpoints: [
        { path: "/api/license/audit", method: "POST", priceUsd: "0.002", amountAtomic: PRICING.auditAtomic },
        { path: "/api/license/mint-signed", method: "POST", priceUsd: "0.003", amountAtomic: PRICING.mintAtomic },
        { path: "/api/license/verify", method: "POST", priceUsd: "0.002", amountAtomic: PRICING.verifyAtomic },
        { path: "/api/license/fixtures", method: "GET", priceUsd: "0.002", amountAtomic: PRICING.fixturesAtomic },
      ],
    },
    repository: GITHUB_REPO_URL,
  };
}

export function buildOpenApiSpec(baseUrl = CANONICAL_URL) {
  const sampleAudit = getSampleAudit("unsigned_uuid_and_client_secret");
  const sampleMint = getSampleMint();
  const sampleVerify = getSampleVerify();
  const sampleFixtures = generateLicenseFixtures({ scenario: "all" });

  return {
    openapi: "3.1.0",
    info: {
      title: SERVICE_NAME,
      version: SERVICE_VERSION,
      description:
        "Zero-DB Ed25519 Offline License Key Engine, Gumroad/Keygen Fee Calculator & 10-Rule Licensing Firewall via x402 ($0.002) & MCP.",
      contact: { name: "Psyverse", url: PAYMENT_PORTAL },
      "x-guidance": `1. Test FREE /api/health, /api/sample/audit, /api/sample/mint, /api/sample/verify, /api/sample/tco, or /mcp first. 2. Paid x402 routes require EIP-3009 Base USDC to ${PAY_TO_ADDRESS} via PAYMENT-SIGNATURE ($0.002-$0.003). 3. Self-host the $19 LicenseMint Kit via POST /api/verify-tx.`,
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: {
          operationId: "getHealth",
          summary: "Service health and endpoint pricing",
          security: [],
          responses: { "200": { description: "Healthy service status JSON" } },
        },
      },
      "/api/sample/audit": {
        get: {
          operationId: "getSampleLicenseAudit",
          summary: "Free calibrated license key & verification code audit sample",
          security: [],
          responses: { "200": { description: "Deterministic licensing audit JSON" } },
        },
      },
      "/api/sample/mint": {
        get: {
          operationId: "getSampleEd25519Mint",
          summary: "Free sample Ed25519 signed LM1 license key & <1ms verifier snippet",
          security: [],
          responses: { "200": { description: "Signed Ed25519 license JSON" } },
        },
      },
      "/api/sample/verify": {
        get: {
          operationId: "getSampleEd25519Verify",
          summary: "Free sample sub-1ms Ed25519 license verification output",
          security: [],
          responses: { "200": { description: "Verification result JSON" } },
        },
      },
      "/api/sample/tco": {
        get: {
          operationId: "getSampleLicensingTco",
          summary: "Free Gumroad vs LemonSqueezy vs Keygen.sh vs Ed25519 fee comparison",
          security: [],
          responses: { "200": { description: "Channel fee & annual savings JSON" } },
        },
      },
      "/api/license/audit": {
        post: {
          operationId: "auditLicenseImplementation",
          summary: "Audit licensing code or token for alg:none, hardcoded client HMAC secrets & missing scope ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: "0.002",
            currency: "USDC",
            network: "eip155:8453",
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    codeText: { type: "string" },
                    token: { type: "string" },
                  },
                },
                example: {
                  token: "550e8400-e29b-41d4-a716-446655440000",
                  codeText: "const LICENSE_SECRET = 'hardcoded-secret'; jwt.decode(tok);",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Deterministic licensing audit JSON",
              content: { "application/json": { example: sampleAudit } },
            },
            "402": { description: "Payment Required (x402 EIP-3009 Base USDC)" },
          },
        },
      },
      "/api/license/mint-signed": {
        post: {
          operationId: "mintSignedLicense",
          summary: "Mint a zero-DB Ed25519 signed LM1 license key & offline verifier snippet ($0.003 Base USDC)",
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: "0.003",
            currency: "USDC",
            network: "eip155:8453",
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    productId: { type: "string" },
                    tier: { type: "string" },
                    customer: { type: "string" },
                    maxSeats: { type: "number" },
                    validDays: { type: "number" },
                  },
                },
                example: {
                  productId: "sovereign-cli-pro",
                  tier: "pro",
                  customer: "buyer@acme.dev",
                  maxSeats: 3,
                  validDays: 365,
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Signed Ed25519 license key & verifier snippet",
              content: { "application/json": { example: { ok: true, algorithm: sampleMint.algorithm, licenseKey: sampleMint.licenseKey } } },
            },
            "402": { description: "Payment Required (x402 EIP-3009 Base USDC)" },
          },
        },
      },
      "/api/license/verify": {
        post: {
          operationId: "verifySignedLicense",
          summary: "Verify an LM1 Ed25519 license key offline against publicKeyPem, productId & CRL ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: "0.002",
            currency: "USDC",
            network: "eip155:8453",
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    licenseKey: { type: "string" },
                    publicKeyPem: { type: "string" },
                    expectedProduct: { type: "string" },
                    machineId: { type: "string" },
                  },
                },
                example: {
                  licenseKey: sampleMint.licenseKey,
                  publicKeyPem: sampleMint.publicKeyPem,
                  expectedProduct: "sovereign-cli-pro",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Offline Ed25519 verification result",
              content: { "application/json": { example: sampleVerify } },
            },
            "402": { description: "Payment Required (x402 EIP-3009 Base USDC)" },
          },
        },
      },
      "/api/license/fixtures": {
        get: {
          operationId: "getLicenseFixtures",
          summary: "Generate calibrated licensing vulnerability & clean Ed25519 test fixtures ($0.002 Base USDC)",
          parameters: [
            {
              name: "scenario",
              in: "query",
              required: false,
              schema: { type: "string", default: "all" },
              description: "Fixture scenario key or 'all'",
            },
          ],
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: "0.002",
            currency: "USDC",
            network: "eip155:8453",
          },
          responses: {
            "200": {
              description: "Calibrated licensing fixtures JSON",
              content: { "application/json": { example: sampleFixtures } },
            },
            "402": { description: "Payment Required (x402 EIP-3009 Base USDC)" },
          },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl = CANONICAL_URL) {
  return `# ${SERVICE_NAME}
> Zero-DB Ed25519 Offline License Key Engine, Gumroad/Keygen Fee Calculator & 10-Rule Licensing Firewall (Base USDC x402 + Streamable HTTP MCP + CLI).

- Live Web: ${baseUrl}/
- Remote MCP: ${baseUrl}/mcp
- x402 Discovery: ${baseUrl}/.well-known/x402.json
- OpenAPI 3.1: ${baseUrl}/openapi.json
- GitHub: ${GITHUB_REPO_URL}
- CLI: npx -y github:gewenbo01-debug/licensemint-x402 --audit --sample

## Free Endpoints
- GET ${baseUrl}/api/health
- GET ${baseUrl}/api/sample/audit
- GET ${baseUrl}/api/sample/mint
- GET ${baseUrl}/api/sample/verify
- GET ${baseUrl}/api/sample/tco
- GET ${baseUrl}/api/sample/fixtures
- GET ${baseUrl}/api/sample-kit

## Paid x402 Endpoints (Base USDC eip155:8453 -> ${PAY_TO_ADDRESS})
- POST ${baseUrl}/api/license/audit ($0.002)
- POST ${baseUrl}/api/license/mint-signed ($0.003)
- POST ${baseUrl}/api/license/verify ($0.002)
- GET ${baseUrl}/api/license/fixtures ($0.002)

## Guides
${LICENSEMINT_GUIDES.map((g) => `- ${baseUrl}/guides/${g.slug}: ${g.title}`).join("\n")}
`;
}
