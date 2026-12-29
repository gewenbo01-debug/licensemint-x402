import { CANONICAL_URL, PRICING, SERVICE_ID, SERVICE_NAME, SERVICE_VERSION } from "./config.js";
import {
  auditLicenseImplementation,
  calculateLicensingTco,
  getSampleAudit,
  getSampleMint,
  mintSignedLicense,
  validateLicenseInput,
  verifySignedLicense,
} from "./licenseEngine.js";
import { buildPaymentRequiredBody, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const TOOL_LIST = [
  {
    name: "audit_license_implementation",
    description:
      "Deterministic 10-rule licensing & token security firewall catching alg:none, hardcoded client HMAC secrets, unsigned UUID keys, missing productId/exp/maxSeats/jti.",
    annotations: {
      title: "10-Rule Licensing Security Firewall",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        codeText: { type: "string", maxLength: 524288, description: "License verification or issuance code snippet" },
        token: { type: "string", maxLength: 524288, description: "Sample license key or JWT string to inspect" },
        sample: { type: "boolean", description: "Return calibrated licensing leak sample" },
      },
    },
  },
  {
    name: "mint_ed25519_license",
    description:
      "Generate a zero-DB Ed25519 keypair and mint an offline-verifiable LM1 license key with scoped productId, tier, exp, maxSeats, jti & <1ms verifier snippet.",
    annotations: {
      title: "Ed25519 Offline License Key Mint",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        productId: { type: "string", maxLength: 120, description: "Target product identifier" },
        tier: { type: "string", maxLength: 40, description: "License tier (pro, team, enterprise)" },
        customer: { type: "string", maxLength: 120, description: "Customer email or wallet" },
        maxSeats: { type: "number", minimum: 1, maximum: 10000, description: "Maximum seats allowed" },
        validDays: { type: "number", minimum: 1, maximum: 3650, description: "Validity window in days" },
        sample: { type: "boolean", description: "Return calibrated sample Ed25519 license" },
      },
    },
  },
  {
    name: "verify_ed25519_license",
    description:
      "Verify an LM1 Ed25519 license key in <1ms against publicKeyPem, exp, nbf, productId, machineId & CRL revocation, or calculate Gumroad/Keygen fee savings.",
    annotations: {
      title: "Ed25519 Offline License Verifier & TCO",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        licenseKey: { type: "string", maxLength: 65536, description: "LM1.<payload>.<sig> license string" },
        publicKeyPem: { type: "string", maxLength: 16384, description: "Ed25519 SPKI public key PEM" },
        expectedProduct: { type: "string", maxLength: 120, description: "Expected productId claim" },
        priceUsd: { type: "number", minimum: 1, maximum: 10000, description: "Optional unit price for TCO fee savings" },
        monthlySales: { type: "number", minimum: 1, maximum: 1000000, description: "Optional monthly sales volume for TCO" },
        sample: { type: "boolean", description: "Return calibrated TCO & verification sample" },
      },
    },
  },
  {
    name: "get_licensemint_health",
    description: "Check LicenseMint x402 service health, Base USDC treasury address & Ed25519 engine status.",
    annotations: {
      title: "LicenseMint Service Health",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
  },
];

export const MCP_TOOLS = TOOL_LIST;

function jsonRpcResult(id, result) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function jsonRpcError(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

async function runWithOptionalX402({ headers, baseUrl, pathname, amountAtomic, description, runner }) {
  const paymentPayload = extractPaymentHeader(headers);
  if (paymentPayload) {
    const resourceUrl = `${baseUrl}${pathname}`;
    const settled = await verifyAndSettleX402({ paymentPayload, amountAtomic, resourceUrl, description });
    if (!settled.ok) {
      return {
        isError: true,
        content: [{ type: "text", text: JSON.stringify(buildPaymentRequiredBody({ amountAtomic, resourceUrl, description })) }],
      };
    }
  }
  const out = await runner();
  return { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] };
}

export async function handleMcpRequest(rpc, { baseUrl = CANONICAL_URL, headers = {} } = {}) {
  if (!rpc || typeof rpc !== "object") return jsonRpcError(null, -32600, "Invalid JSON-RPC request");
  const { id, method, params } = rpc;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }
  if (method === "initialize") {
    return jsonRpcResult(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: SERVICE_ID, title: SERVICE_NAME, version: SERVICE_VERSION },
    });
  }
  if (method === "ping") return jsonRpcResult(id, {});
  if (method === "tools/list") return jsonRpcResult(id, { tools: TOOL_LIST });

  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments || {};

    if (name === "get_licensemint_health") {
      return jsonRpcResult(id, {
        content: [{ type: "text", text: JSON.stringify({ ok: true, service: SERVICE_ID, version: SERVICE_VERSION, canonicalUrl: CANONICAL_URL, tools: TOOL_LIST.length }, null, 2) }],
      });
    }

    if (name === "audit_license_implementation") {
      const err = validateLicenseInput(args);
      if (err) return jsonRpcError(id, -32602, err);
      const result = await runWithOptionalX402({
        headers,
        baseUrl,
        pathname: "/api/license/audit",
        amountAtomic: PRICING.auditAtomic,
        description: "10-Rule Licensing & Token Security Audit ($0.002 Base USDC)",
        runner: async () =>
          args.sample || (!args.codeText && !args.token)
            ? getSampleAudit("unsigned_uuid_and_client_secret")
            : auditLicenseImplementation(args),
      });
      return jsonRpcResult(id, result);
    }

    if (name === "mint_ed25519_license") {
      const result = await runWithOptionalX402({
        headers,
        baseUrl,
        pathname: "/api/license/mint-signed",
        amountAtomic: PRICING.mintAtomic,
        description: "Ed25519 Offline License Key Mint & Verifier Emitter ($0.003 Base USDC)",
        runner: async () => (args.sample ? getSampleMint() : mintSignedLicense(args)),
      });
      return jsonRpcResult(id, result);
    }

    if (name === "verify_ed25519_license") {
      const result = await runWithOptionalX402({
        headers,
        baseUrl,
        pathname: "/api/license/verify",
        amountAtomic: PRICING.verifyAtomic,
        description: "Ed25519 Offline License Key Verifier ($0.002 Base USDC)",
        runner: async () => {
          if (args.priceUsd || args.monthlySales) {
            return calculateLicensingTco(args);
          }
          if (args.sample || (!args.licenseKey && !args.publicKeyPem)) {
            const minted = getSampleMint();
            return {
              verification: verifySignedLicense({
                licenseKey: minted.licenseKey,
                publicKeyPem: minted.publicKeyPem,
                expectedProduct: "sovereign-cli-pro",
              }),
              tcoSavings: calculateLicensingTco({}),
            };
          }
          return verifySignedLicense(args);
        },
      });
      return jsonRpcResult(id, result);
    }

    return jsonRpcError(id, -32601, `Unknown tool: ${name}`);
  }

  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}
