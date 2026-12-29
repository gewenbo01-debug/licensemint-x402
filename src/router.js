import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CANONICAL_URL,
  LICENSEMINT_GUIDES,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import { buildLlmsTxt, buildMcpManifest, buildOpenApiSpec, buildX402Catalog } from "./discovery.js";
import { MCP_TOOLS, handleMcpRequest } from "./mcp.js";
import { renderBadgeSvg, renderGuidePage, renderHomePage, renderReportPage } from "./pages.js";
import {
  auditLicenseImplementation,
  calculateLicensingTco,
  generateLicenseFixtures,
  getSampleAudit,
  getSampleMint,
  getSampleVerify,
  mintSignedLicense,
  validateLicenseInput,
  verifySignedLicense,
} from "./licenseEngine.js";
import {
  buildSampleZipBuffer,
  buildZipBuffer,
  getKitManifest,
  verifyKitToken,
  verifyOnChainStablecoinOrder,
} from "./txVerifier.js";
import {
  buildCompactPaymentHeader,
  buildPaymentRequiredBody,
  encodeBase64Json,
  extractPaymentHeader,
  verifyAndSettleX402,
} from "./x402.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, PAYMENT-SIGNATURE, X-PAYMENT, Authorization",
    "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    ...extra,
  };
}

function sendRaw(req, res, statusCode, body, headers = {}) {
  res.writeHead(statusCode, corsHeaders(headers));
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}

function sendJson(req, res, statusCode, data, extraHeaders = {}) {
  sendRaw(req, res, statusCode, JSON.stringify(data, null, 2), {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
}

function sendHtml(req, res, statusCode, html) {
  sendRaw(req, res, statusCode, html, {
    "Content-Type": "text/html; charset=utf-8",
  });
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function getBaseUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  if (host.includes("licensemint.psyverse.fun")) return CANONICAL_URL;
  if (!host) return CANONICAL_URL;
  const proto =
    req.headers["x-forwarded-proto"] ||
    (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function handlePaidX402Route({
  req,
  res,
  baseUrl,
  amountAtomic,
  description,
  bazaarMeta,
  validateInput,
  runner,
}) {
  const resourceUrl = `${baseUrl}${new URL(req.url, baseUrl).pathname}`;
  const paymentPayload = extractPaymentHeader(req.headers);

  if (!paymentPayload) {
    const body = buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta });
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED":
        encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const inputError = validateInput ? validateInput() : null;
  if (inputError) {
    return sendJson(req, res, 400, { error: inputError });
  }

  let settled;
  try {
    settled = await verifyAndSettleX402({
      paymentPayload,
      amountAtomic,
      resourceUrl,
      description,
    });
  } catch (err) {
    return sendJson(req, res, 400, { error: err?.message || "Invalid payment payload" });
  }

  if (!settled.ok) {
    const body = {
      ...buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta }),
      verificationFailedReason: settled.reason,
    };
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED":
        encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const result = await runner();
  const receiptHeader = encodeBase64Json({
    success: true,
    payer: settled.payer,
    settlement: settled.settlement,
  });
  return sendJson(req, res, 200, { ...result, paymentSettled: true, payer: settled.payer }, {
    "PAYMENT-RESPONSE": receiptHeader,
    "X-PAYMENT-RESPONSE": receiptHeader,
  });
}

function servePublicAsset(req, res, filename, contentType) {
  const filePath = path.join(PUBLIC_DIR, filename);
  if (!fs.existsSync(filePath)) return false;
  const buf = fs.readFileSync(filePath);
  sendRaw(req, res, 200, buf, {
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=3600",
  });
  return true;
}

export async function routeRequest(req, res) {
  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders());
      res.end();
      return;
    }

    const baseUrl = getBaseUrl(req);
    const parsedUrl = new URL(req.url || "/", baseUrl);
    const pathname = parsedUrl.pathname;

    if (pathname === "/" && (req.method === "GET" || req.method === "HEAD")) {
      return sendHtml(req, res, 200, renderHomePage());
    }
    if (pathname === "/icon.svg" && (req.method === "GET" || req.method === "HEAD")) {
      if (servePublicAsset(req, res, "icon.svg", "image/svg+xml")) return;
    }
    if (pathname === "/og.png" && (req.method === "GET" || req.method === "HEAD")) {
      if (servePublicAsset(req, res, "og.png", "image/png")) return;
    }
    if (pathname === "/robots.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(
        req,
        res,
        200,
        `User-agent: *\nAllow: /\nSitemap: ${CANONICAL_URL}/sitemap.xml\n`,
        { "Content-Type": "text/plain; charset=utf-8" }
      );
    }
    if (pathname === "/sitemap.xml" && (req.method === "GET" || req.method === "HEAD")) {
      const urls = [
        `${CANONICAL_URL}/`,
        `${CANONICAL_URL}/report`,
        ...LICENSEMINT_GUIDES.map((g) => `${CANONICAL_URL}/guides/${g.slug}`),
      ];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url><loc>${u}</loc></url>`)
        .join("\n")}\n</urlset>\n`;
      return sendRaw(req, res, 200, xml, { "Content-Type": "application/xml; charset=utf-8" });
    }
    if (pathname === "/llms.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, buildLlmsTxt(baseUrl), { "Content-Type": "text/plain; charset=utf-8" });
    }
    if (
      (pathname === "/.well-known/x402.json" || pathname === "/.well-known/x402") &&
      (req.method === "GET" || req.method === "HEAD")
    ) {
      return sendJson(req, res, 200, buildX402Catalog(baseUrl));
    }
    if (pathname === "/.well-known/mcp.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, buildMcpManifest(baseUrl));
    }
    if (pathname === "/openapi.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, buildOpenApiSpec(baseUrl));
    }

    if (pathname.startsWith("/guides/") && (req.method === "GET" || req.method === "HEAD")) {
      const slug = pathname.replace("/guides/", "").replace(/\/$/, "");
      const guide = LICENSEMINT_GUIDES.find((g) => g.slug === slug);
      if (!guide) return sendJson(req, res, 404, { error: "Guide not found" });
      return sendHtml(req, res, 200, renderGuidePage(guide));
    }

    if (pathname === "/badge.svg" && (req.method === "GET" || req.method === "HEAD")) {
      const scenario = parsedUrl.searchParams.get("scenario") || "ed25519";
      const svg = renderBadgeSvg({ label: `LicenseMint ${scenario}`, status: "Ed25519 · $0.002" });
      return sendRaw(req, res, 200, svg, {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      });
    }

    if (pathname === "/report" && (req.method === "GET" || req.method === "HEAD")) {
      const scenario = parsedUrl.searchParams.get("scenario") || "unsigned_uuid_and_client_secret";
      const report =
        scenario === "mint"
          ? getSampleMint()
          : scenario === "verify"
          ? getSampleVerify()
          : scenario === "tco"
          ? calculateLicensingTco({})
          : getSampleAudit(scenario);
      return sendHtml(req, res, 200, renderReportPage({ scenario, report }));
    }

    if (pathname === "/api/health" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        ok: true,
        service: SERVICE_ID,
        name: SERVICE_NAME,
        version: SERVICE_VERSION,
        canonicalUrl: CANONICAL_URL,
        payTo: PAY_TO_ADDRESS,
        network: "eip155:8453",
        runtime: "pure-node-ed25519-zero-dep",
        mcpTools: MCP_TOOLS.length,
        paidEndpoints: [
          { path: "/api/license/audit", usd: PRICING.auditUsd },
          { path: "/api/license/mint-signed", usd: PRICING.mintUsd },
          { path: "/api/license/verify", usd: PRICING.verifyUsd },
          { path: "/api/license/fixtures", usd: PRICING.fixturesUsd },
        ],
      });
    }

    if (pathname === "/api/sample/audit" && (req.method === "GET" || req.method === "HEAD")) {
      const scenario = parsedUrl.searchParams.get("scenario") || "unsigned_uuid_and_client_secret";
      return sendJson(req, res, 200, getSampleAudit(scenario));
    }
    if (pathname === "/api/sample/mint" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleMint());
    }
    if (pathname === "/api/sample/verify" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleVerify());
    }
    if (pathname === "/api/sample/tco" && (req.method === "GET" || req.method === "HEAD")) {
      const priceUsd = Number(parsedUrl.searchParams.get("priceUsd") || 29);
      const monthlySales = Number(parsedUrl.searchParams.get("monthlySales") || 200);
      return sendJson(req, res, 200, calculateLicensingTco({ priceUsd, monthlySales }));
    }
    if (pathname === "/api/sample/fixtures" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, generateLicenseFixtures({ scenario: "all" }));
    }

    if (pathname === "/api/preview" && req.method === "POST") {
      const body = await readJsonBody(req);
      const mode = body.mode || "audit";
      if (mode === "mint") {
        return sendJson(req, res, 200, mintSignedLicense(body));
      }
      if (mode === "verify") {
        if (body.licenseKey && body.publicKeyPem) {
          return sendJson(req, res, 200, verifySignedLicense(body));
        }
        return sendJson(req, res, 200, getSampleVerify());
      }
      if (mode === "tco") {
        return sendJson(req, res, 200, calculateLicensingTco(body));
      }
      if (mode === "fixtures") {
        return sendJson(req, res, 200, generateLicenseFixtures({ scenario: body.scenario || "all" }));
      }
      if (body.codeText || body.token || body.licenseKey) {
        const err = validateLicenseInput(body);
        if (err) return sendJson(req, res, 400, { error: err });
        return sendJson(req, res, 200, auditLicenseImplementation(body));
      }
      return sendJson(req, res, 200, getSampleAudit(body.scenario || "unsigned_uuid_and_client_secret"));
    }

    if (pathname === "/api/kit-manifest" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getKitManifest());
    }
    if (pathname === "/api/sample-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const zip = buildSampleZipBuffer();
      return sendRaw(req, res, 200, zip, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="licensemint-sample-kit.zip"',
      });
    }
    if (pathname === "/api/verify-tx" && req.method === "POST") {
      const body = await readJsonBody(req);
      const verified = await verifyOnChainStablecoinOrder({ chain: body.chain, txHash: body.txHash });
      return sendJson(req, res, verified.status, verified);
    }
    if (pathname === "/api/download-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const token = parsedUrl.searchParams.get("token") || "";
      const check = verifyKitToken(token);
      if (!check.valid) return sendJson(req, res, 401, { error: check.reason });
      const zip = buildZipBuffer();
      return sendRaw(req, res, 200, zip, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="licensemint-licensing-kit-v1.0.zip"',
      });
    }

    if (pathname === "/api/license/audit" && (req.method === "GET" || req.method === "POST")) {
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.auditAtomic,
        description: "10-Rule Licensing & Token Security Audit ($0.002 Base USDC)",
        bazaarMeta: {
          name: "LicenseMint Security Firewall",
          method: req.method,
          bodyParams: {
            token: "550e8400-e29b-41d4-a716-446655440000",
            codeText: "const LICENSE_SECRET = 'hardcoded-secret'; jwt.decode(tok);",
          },
          requiredParams: ["codeText"],
        },
        validateInput: () => validateLicenseInput(body),
        runner: async () =>
          body.sample || (!body.codeText && !body.token && !body.licenseKey)
            ? getSampleAudit("unsigned_uuid_and_client_secret")
            : auditLicenseImplementation(body),
      });
    }

    if (pathname === "/api/license/mint-signed" && (req.method === "GET" || req.method === "POST")) {
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      const sampleMint = getSampleMint();
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.mintAtomic,
        description: "Ed25519 Offline License Key Mint & Verifier Emitter ($0.003 Base USDC)",
        bazaarMeta: {
          name: "LicenseMint Ed25519 Mint",
          method: req.method,
          bodyParams: {
            productId: "sovereign-cli-pro",
            tier: "pro",
            customer: "buyer@acme.dev",
            maxSeats: 3,
            validDays: 365,
          },
          requiredParams: ["productId"],
          outputExample: {
            ok: true,
            algorithm: sampleMint.algorithm,
            licenseKey: sampleMint.licenseKey,
            payload: sampleMint.payload,
          },
        },
        validateInput: () => validateLicenseInput(body),
        runner: async () => (body.sample ? sampleMint : mintSignedLicense(body)),
      });
    }

    if (pathname === "/api/license/verify" && (req.method === "GET" || req.method === "POST")) {
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      const sampleVerify = getSampleVerify();
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.verifyAtomic,
        description: "Ed25519 Offline License Key Verifier ($0.002 Base USDC)",
        bazaarMeta: {
          name: "LicenseMint Ed25519 Verifier",
          method: req.method,
          bodyParams: {
            licenseKey: sampleVerify.licenseKey,
            publicKeyPem: "-----BEGIN PUBLIC KEY-----...",
            expectedProduct: "sovereign-cli-pro",
          },
          requiredParams: ["licenseKey", "publicKeyPem"],
          outputExample: {
            ok: true,
            valid: sampleVerify.valid,
            algorithm: sampleVerify.algorithm,
            remainingDays: sampleVerify.remainingDays,
          },
        },
        validateInput: () => validateLicenseInput(body),
        runner: async () =>
          body.sample || (!body.licenseKey && !body.publicKeyPem) ? sampleVerify : verifySignedLicense(body),
      });
    }

    if (pathname === "/api/license/fixtures" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const scenario = parsedUrl.searchParams.get("scenario") || "all";
      const sampleFixtures = generateLicenseFixtures({ scenario: "all" });
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.fixturesAtomic,
        description: "Calibrated Licensing & Ed25519 Test Fixtures ($0.002 Base USDC)",
        bazaarMeta: {
          name: "LicenseMint Test Fixtures",
          method: "GET",
          queryParams: { scenario: "all" },
          outputExample: { ok: true, fixturesCount: sampleFixtures.fixturesCount },
        },
        runner: async () => generateLicenseFixtures({ scenario }),
      });
    }

    if (pathname === "/mcp" && req.method === "POST") {
      const rpc = await readJsonBody(req);
      const reply = await handleMcpRequest(rpc, { baseUrl, headers: req.headers });
      if (reply === null) return sendRaw(req, res, 202, "", {});
      return sendJson(req, res, 200, reply);
    }

    if (pathname === "/mcp" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        ok: true,
        protocol: "mcp-streamable-http",
        service: SERVICE_ID,
        tools: MCP_TOOLS.map((t) => t.name),
      });
    }

    return sendJson(req, res, 404, { error: "Not found", path: pathname });
  } catch (err) {
    return sendJson(req, res, 500, { error: err?.message || "Internal server error" });
  }
}
