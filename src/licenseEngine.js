import crypto from "node:crypto";

const RULE_WEIGHTS = { CRITICAL: 35, HIGH: 22, MEDIUM: 12, LOW: 5 };

function b64urlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), "utf8");
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlDecode(str) {
  const clean = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.length % 4 ? "=".repeat(4 - (clean.length % 4)) : "";
  return Buffer.from(clean + pad, "base64");
}

function tryParseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function makeVerifierSnippet(publicKeyPem, productId) {
  const singleLinePem = publicKeyPem.trim().replace(/\n/g, "\\n");
  return `import crypto from "node:crypto";

const PUBLIC_KEY = "${singleLinePem}";

export function verifyLicenseOffline(token, { expectedProduct = "${productId}", machineId = null, revoked = [] } = {}) {
  const parts = String(token || "").trim().split(".");
  if (parts.length !== 3 || parts[0] !== "LM1") return { valid: false, reason: "Invalid token prefix" };
  const payloadBuf = Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const sigBuf = Buffer.from(parts[2].replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const ok = crypto.verify(null, payloadBuf, PUBLIC_KEY, sigBuf);
  if (!ok) return { valid: false, reason: "Bad Ed25519 signature" };
  const claims = JSON.parse(payloadBuf.toString("utf8"));
  const now = Math.floor(Date.now() / 1000);
  if (claims.exp && now > Number(claims.exp) + 60) return { valid: false, reason: "License expired" };
  if (expectedProduct && claims.productId !== expectedProduct) return { valid: false, reason: "Product mismatch" };
  if (machineId && claims.machineId && claims.machineId !== machineId) return { valid: false, reason: "Machine mismatch" };
  if (revoked.includes(claims.jti)) return { valid: false, reason: "License revoked" };
  return { valid: true, claims };
}`;
}

export function validateLicenseInput(body = {}) {
  if (!body || typeof body !== "object") return "Request body must be a JSON object";
  if (body.sample) return null;
  const fields = ["codeText", "token", "licenseKey", "publicKeyPem"];
  for (const key of fields) {
    if (body[key] !== undefined && typeof body[key] !== "string") {
      return `${key} must be a string`;
    }
    if (typeof body[key] === "string" && body[key].length > 524288) {
      return `${key} exceeds 512KB limit`;
    }
  }
  return null;
}

export function mintSignedLicense({
  productId = "my-saas-pro",
  tier = "pro",
  customer = "dev@acme.dev",
  maxSeats = 3,
  validDays = 365,
  machineId = null,
  privateKeyPem = null,
  publicKeyPem = null,
} = {}) {
  let priv = privateKeyPem;
  let pub = publicKeyPem;
  if (!priv || !pub) {
    const pair = crypto.generateKeyPairSync("ed25519", {
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    priv = pair.privateKey;
    pub = pair.publicKey;
  }

  const now = Math.floor(Date.now() / 1000);
  const days = Math.max(1, Math.min(3650, Number(validDays) || 365));
  const seats = Math.max(1, Math.min(10000, Number(maxSeats) || 1));
  const payload = {
    v: 1,
    alg: "Ed25519",
    productId: String(productId || "default-product").slice(0, 80),
    tier: String(tier || "pro").slice(0, 40),
    sub: String(customer || "buyer@example.com").slice(0, 120),
    maxSeats: seats,
    ...(machineId ? { machineId: String(machineId).slice(0, 128) } : {}),
    iat: now,
    nbf: now - 30,
    exp: now + days * 86400,
    jti: "lic_" + crypto.randomBytes(10).toString("hex"),
    kid: "ed25519-v1",
  };

  const payloadJson = JSON.stringify(payload);
  const sig = crypto.sign(null, Buffer.from(payloadJson, "utf8"), priv);
  const licenseKey = `LM1.${b64urlEncode(payloadJson)}.${b64urlEncode(sig)}`;

  return {
    ok: true,
    algorithm: "Ed25519",
    licenseKey,
    payload,
    publicKeyPem: pub,
    privateKeyPemProvided: Boolean(privateKeyPem),
    verifierSnippet: makeVerifierSnippet(pub, payload.productId),
    verificationLatencyEstimateMs: "<1",
  };
}

export function verifySignedLicense({
  licenseKey = "",
  publicKeyPem = "",
  expectedProduct = null,
  machineId = null,
  revokedJtis = [],
  nowEpoch = null,
} = {}) {
  const startNs = process.hrtime.bigint();
  const raw = String(licenseKey || "").trim();
  const parts = raw.split(".");
  if (parts.length !== 3 || parts[0] !== "LM1") {
    return {
      ok: true,
      valid: false,
      reason: "Invalid license format (expected LM1.<payload>.<sig>)",
      elapsedMs: Number(process.hrtime.bigint() - startNs) / 1e6,
    };
  }
  if (!publicKeyPem || !publicKeyPem.includes("PUBLIC KEY")) {
    return {
      ok: true,
      valid: false,
      reason: "Missing Ed25519 SPKI publicKeyPem",
      elapsedMs: Number(process.hrtime.bigint() - startNs) / 1e6,
    };
  }

  let payloadBuf;
  let sigBuf;
  let claims;
  try {
    payloadBuf = b64urlDecode(parts[1]);
    sigBuf = b64urlDecode(parts[2]);
    claims = JSON.parse(payloadBuf.toString("utf8"));
  } catch {
    return {
      ok: true,
      valid: false,
      reason: "Malformed base64url or JSON payload",
      elapsedMs: Number(process.hrtime.bigint() - startNs) / 1e6,
    };
  }

  let sigOk = false;
  try {
    sigOk = crypto.verify(null, payloadBuf, publicKeyPem, sigBuf);
  } catch {
    sigOk = false;
  }
  if (!sigOk) {
    return {
      ok: true,
      valid: false,
      reason: "Ed25519 signature verification failed",
      elapsedMs: Number(process.hrtime.bigint() - startNs) / 1e6,
    };
  }

  const now = Number.isFinite(Number(nowEpoch)) && nowEpoch !== null ? Number(nowEpoch) : Math.floor(Date.now() / 1000);
  if (claims.nbf && now + 60 < Number(claims.nbf)) {
    return { ok: true, valid: false, reason: "License not valid yet (nbf)", claims, elapsedMs: Number(process.hrtime.bigint() - startNs) / 1e6 };
  }
  if (claims.exp && now > Number(claims.exp) + 60) {
    return { ok: true, valid: false, reason: "License expired (exp)", claims, elapsedMs: Number(process.hrtime.bigint() - startNs) / 1e6 };
  }
  if (expectedProduct && claims.productId !== expectedProduct) {
    return { ok: true, valid: false, reason: `Product mismatch: expected ${expectedProduct}, got ${claims.productId}`, claims, elapsedMs: Number(process.hrtime.bigint() - startNs) / 1e6 };
  }
  if (machineId && claims.machineId && claims.machineId !== machineId) {
    return { ok: true, valid: false, reason: "Machine fingerprint mismatch", claims, elapsedMs: Number(process.hrtime.bigint() - startNs) / 1e6 };
  }
  const revSet = new Set(Array.isArray(revokedJtis) ? revokedJtis : []);
  if (claims.jti && revSet.has(claims.jti)) {
    return { ok: true, valid: false, reason: `License revoked (${claims.jti})`, claims, elapsedMs: Number(process.hrtime.bigint() - startNs) / 1e6 };
  }

  return {
    ok: true,
    valid: true,
    algorithm: "Ed25519",
    claims,
    remainingDays: claims.exp ? Math.max(0, Math.round((Number(claims.exp) - now) / 86400)) : null,
    elapsedMs: Number((Number(process.hrtime.bigint() - startNs) / 1e6).toFixed(3)),
  };
}

export function calculateLicensingTco({ priceUsd = 29, monthlySales = 200, activeMachines = 1200 } = {}) {
  const p = Math.max(1, Number(priceUsd) || 29);
  const n = Math.max(1, Number(monthlySales) || 200);
  const machines = Math.max(1, Number(activeMachines) || 1200);
  const grossMonthly = p * n;

  const gumroadFee = n * (p * 0.1 + 0.5);
  const lemonSqueezyFee = n * (p * 0.05 + 0.5);
  const paddleFee = n * (p * 0.05 + 0.5);
  const stripeFee = n * (p * 0.029 + 0.3);
  const keygenTierFee = machines <= 50 ? 0 : machines <= 1000 ? 29 : 99;
  const stripePlusKeygenFee = stripeFee + keygenTierFee;
  const selfHostedStripeFee = stripeFee;
  const selfHostedBaseUsdcFee = 0;

  return {
    ok: true,
    inputs: { priceUsd: p, monthlySales: n, activeMachines: machines, grossMonthlyUsd: Number(grossMonthly.toFixed(2)) },
    channels: [
      { channel: "Gumroad (10% + $0.50)", monthlyFeeUsd: Number(gumroadFee.toFixed(2)), annualFeeUsd: Number((gumroadFee * 12).toFixed(2)), netMonthlyUsd: Number((grossMonthly - gumroadFee).toFixed(2)) },
      { channel: "LemonSqueezy (5% + $0.50)", monthlyFeeUsd: Number(lemonSqueezyFee.toFixed(2)), annualFeeUsd: Number((lemonSqueezyFee * 12).toFixed(2)), netMonthlyUsd: Number((grossMonthly - lemonSqueezyFee).toFixed(2)) },
      { channel: "Paddle (5% + $0.50)", monthlyFeeUsd: Number(paddleFee.toFixed(2)), annualFeeUsd: Number((paddleFee * 12).toFixed(2)), netMonthlyUsd: Number((grossMonthly - paddleFee).toFixed(2)) },
      { channel: `Stripe + Keygen.sh ($${keygenTierFee}/mo)`, monthlyFeeUsd: Number(stripePlusKeygenFee.toFixed(2)), annualFeeUsd: Number((stripePlusKeygenFee * 12).toFixed(2)), netMonthlyUsd: Number((grossMonthly - stripePlusKeygenFee).toFixed(2)) },
      { channel: "Stripe + LicenseMint Ed25519 ($0/mo)", monthlyFeeUsd: Number(selfHostedStripeFee.toFixed(2)), annualFeeUsd: Number((selfHostedStripeFee * 12).toFixed(2)), netMonthlyUsd: Number((grossMonthly - selfHostedStripeFee).toFixed(2)) },
      { channel: "Base USDC + LicenseMint Ed25519 (0% Fee)", monthlyFeeUsd: 0, annualFeeUsd: 0, netMonthlyUsd: Number(grossMonthly.toFixed(2)) },
    ],
    annualSavingsVsGumroadWithStripeUsd: Number(((gumroadFee - selfHostedStripeFee) * 12).toFixed(2)),
    annualSavingsVsGumroadWithUsdcUsd: Number((gumroadFee * 12).toFixed(2)),
    annualSavingsVsKeygenUsd: Number((keygenTierFee * 12).toFixed(2)),
    kitPaybackSalesCount: Math.max(1, Math.ceil(19 / Math.max(0.5, (gumroadFee - selfHostedStripeFee) / n))),
  };
}

export function auditLicenseImplementation({ codeText = "", token = "", licenseKey = "" } = {}) {
  const code = String(codeText || "");
  const tok = String(token || licenseKey || "").trim();
  const findings = [];
  const pushFinding = (ruleId, severity, title, detail, fix) => {
    if (!findings.some((f) => f.ruleId === ruleId)) {
      findings.push({ ruleId, severity, title, detail, fix });
    }
  };

  let jwtHeader = null;
  let jwtPayload = null;
  if (tok && tok.split(".").length === 3 && !tok.startsWith("LM1.")) {
    const [h, p] = tok.split(".");
    jwtHeader = tryParseJson(b64urlDecode(h).toString("utf8"));
    jwtPayload = tryParseJson(b64urlDecode(p).toString("utf8"));
  } else if (tok.startsWith("LM1.") && tok.split(".").length === 3) {
    jwtPayload = tryParseJson(b64urlDecode(tok.split(".")[1]).toString("utf8"));
  }

  // LIC-01: alg:none or jwt.decode without signature check
  if (
    (jwtHeader && String(jwtHeader.alg || "").toLowerCase() === "none") ||
    /["']alg["']\s*:\s*["']none["']/i.test(code) ||
    (/\bjwt\.decode\s*\(/i.test(code) && !/\bjwt\.verify\s*\(/i.test(code) && !/crypto\.verify/i.test(code))
  ) {
    pushFinding(
      "LIC-01",
      "CRITICAL",
      "Unverified alg:none or jwt.decode() bypass",
      "Token uses alg:'none' or application calls jwt.decode() without cryptographic signature verification, letting any user forge a paid license.",
      "Replace jwt.decode() with crypto.verify(null, payload, ED25519_PUBLIC_KEY, sig) or pin algorithms: ['Ed25519']."
    );
  }

  // LIC-02: Client-side symmetric HMAC / signing secret literal
  if (
    /(?:HMAC_SECRET|LICENSE_SECRET|SIGNING_SECRET|JWT_SECRET|APP_SECRET)\s*[:=]\s*["'][^"']{4,}["']/i.test(code) ||
    (/createHmac\s*\(/i.test(code) && /["'][A-Za-z0-9_-]{8,}["']/.test(code) && !/PUBLIC\s+KEY/i.test(code))
  ) {
    pushFinding(
      "LIC-02",
      "CRITICAL",
      "Symmetric signing secret embedded in client code",
      "Hardcoded HMAC/JWT secret in CLI, Electron, or frontend code allows buyers to extract the secret and mint unlimited free licenses.",
      "Sign licenses exclusively server-side with an Ed25519 private key and embed only the read-only SPKI public key in client code."
    );
  }

  // LIC-03: Unsigned UUID / random alphanumeric key with no cryptographic signature
  const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tok) || /^[A-Z0-9]{4}(?:-[A-Z0-9]{4}){2,5}$/.test(tok);
  if (
    uuidLike ||
    (/crypto\.randomUUID\s*\(\)/.test(code) && !/crypto\.sign|Ed25519|BEGIN PUBLIC KEY/i.test(code))
  ) {
    pushFinding(
      "LIC-03",
      "HIGH",
      "Unsigned opaque license key requires online DB roundtrip",
      "Plain UUID or dashed random strings carry zero cryptographic signature or entitlement claims, breaking offline CLI/desktop usage and forcing a central server check.",
      "Switch to signed LM1.<payload>.<sig> Ed25519 tokens carrying tier, exp, productId, and maxSeats."
    );
  }

  // LIC-04: Missing exp expiration claim
  if (
    (jwtPayload && !jwtPayload.exp) ||
    (code && /sign|issueLicense|mintLicense/i.test(code) && !/\bexp\b|\bexpiresAt\b/i.test(code))
  ) {
    pushFinding(
      "LIC-04",
      "HIGH",
      "Missing expiration (exp) claim on license entitlement",
      "Tokens without an explicit exp timestamp grant perpetual access even after subscriptions cancel or trials end.",
      "Include Unix epoch exp in every signed license payload and reject tokens past exp + 60s clock skew."
    );
  }

  // LIC-05: Missing productId / aud scope binding
  if (
    (jwtPayload && !jwtPayload.productId && !jwtPayload.aud) ||
    (code && /verify|decode|checkLicense/i.test(code) && !/productId|\baud\b|product_id/i.test(code))
  ) {
    pushFinding(
      "LIC-05",
      "HIGH",
      "Missing productId / aud scope binding",
      "Without verifying claims.productId or aud, a cheap starter key for Product A can be replayed against flagship Product B.",
      "Embed productId inside signed claims and assert claims.productId === EXPECTED_PRODUCT_ID during verification."
    );
  }

  // LIC-06: Missing maxSeats or machineId cap
  if (
    (jwtPayload && !jwtPayload.maxSeats && !jwtPayload.seats && !jwtPayload.machineId) ||
    (code && /verify|mint|issueLicense/i.test(code) && !/maxSeats|seats|machineId|fingerprint/i.test(code))
  ) {
    pushFinding(
      "LIC-06",
      "MEDIUM",
      "Uncapped seat sharing (missing maxSeats / machineId)",
      "One paid license key can be shared publicly across unlimited machines or CI runners without seat or machine constraints.",
      "Add maxSeats (and optional SHA-256 machineId binding) inside the signed payload."
    );
  }

  // LIC-07: Predictable Math.random() or sequential counter keys
  if (/Math\.random\s*\(\)/.test(code) || /(?:LIC|KEY)-0*\d{1,5}$/i.test(tok) || /\bseq\s*\+\+|\bcounter\s*\+\+/i.test(code)) {
    pushFinding(
      "LIC-07",
      "MEDIUM",
      "Predictable Math.random() or sequential license key generation",
      "Non-cryptographic Math.random() or sequential counters allow attackers to guess valid keys or collide license IDs.",
      "Generate nonces via crypto.randomBytes(10) and sign payloads with Ed25519."
    );
  }

  // LIC-08: Missing revocation jti / kid rotation support
  if (
    (jwtPayload && !jwtPayload.jti) ||
    (code && /verify|mint|issueLicense/i.test(code) && !/\bjti\b|revoked|crl/i.test(code))
  ) {
    pushFinding(
      "LIC-08",
      "MEDIUM",
      "No revocation nonce (jti) or key-rotation id (kid)",
      "When a buyer disputes a Stripe charge or requests a refund, there is no jti identifier to block the issued key.",
      "Include a unique jti and kid in every license and validate against a compact signed revocation list."
    );
  }

  // LIC-09: Missing nbf / clock-skew grace
  if (code && /exp\s*<|Date\.now\(\)/.test(code) && !/\bnbf\b|skew|grace|60/i.test(code)) {
    pushFinding(
      "LIC-09",
      "LOW",
      "No clock-skew tolerance or nbf boundary check",
      "Strict timestamp equality without a 60-second clock-skew grace causes false rejections on containers with slight NTP drift.",
      "Allow a +/- 60 second clock-skew window when checking nbf and exp."
    );
  }

  // LIC-10: Missing explicit algorithm pinning in verifier
  if (code && /jwt\.verify\s*\(/i.test(code) && !/algorithms\s*:/i.test(code)) {
    pushFinding(
      "LIC-10",
      "LOW",
      "jwt.verify() lacks explicit algorithms allowlist",
      "Calling jwt.verify(token, key) without algorithms: ['Ed25519'] risks algorithm confusion if public PEM bytes are reused.",
      "Always pin algorithms: ['Ed25519'] or use raw crypto.verify(null, payload, ED25519_PUBLIC_KEY, sig)."
    );
  }

  const riskScore = Math.min(
    100,
    findings.reduce((sum, f) => sum + (RULE_WEIGHTS[f.severity] || 5), 0)
  );
  const readinessScore = Math.max(0, 100 - riskScore);
  const verdict = findings.some((f) => f.severity === "CRITICAL" || f.severity === "HIGH")
    ? "BLOCK"
    : findings.length > 0
    ? "WARN"
    : "ALLOW";

  return {
    ok: true,
    verdict,
    riskScore,
    readinessScore,
    findingsCount: findings.length,
    findings,
    inspectedTokenPrefix: tok ? tok.slice(0, 16) : null,
  };
}

export function generateLicenseFixtures({ scenario = "all" } = {}) {
  const sampleMint = mintSignedLicense({
    productId: "sovereign-cli-pro",
    tier: "pro",
    customer: "founder@acme.dev",
    maxSeats: 3,
    validDays: 365,
  });

  const all = {
    unsigned_uuid_and_client_secret: {
      scenario: "unsigned_uuid_and_client_secret",
      expectedVerdict: "BLOCK",
      token: "550e8400-e29b-41d4-a716-446655440000",
      codeText: `import jwt from "jsonwebtoken";
const LICENSE_SECRET = "hardcoded-client-hmac-secret-123";
export function checkLicense(tok) {
  const decoded = jwt.decode(tok);
  return decoded && decoded.tier === "pro";
}`,
    },
    cross_product_and_no_seats: {
      scenario: "cross_product_and_no_seats",
      expectedVerdict: "BLOCK",
      token: "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJ0aWVyIjoicHJvIn0.",
      codeText: `export function issueLicense() {
  const key = "LIC-" + Math.floor(Math.random() * 10000);
  return { key, tier: "pro" };
}`,
    },
    missing_alg_pin: {
      scenario: "missing_alg_pin",
      expectedVerdict: "WARN",
      token: sampleMint.licenseKey,
      codeText: `import jwt from "jsonwebtoken";
export function verifyToken(tok, pubKey) {
  return jwt.verify(tok, pubKey); // missing algorithms pin, productId, maxSeats, jti
}`,
    },
    clean_ed25519_offline: {
      scenario: "clean_ed25519_offline",
      expectedVerdict: "ALLOW",
      token: sampleMint.licenseKey,
      publicKeyPem: sampleMint.publicKeyPem,
      codeText: `import crypto from "node:crypto";
// Verified via Ed25519 SPKI public key only (no symmetric secret)
export function verifyLicense(token, publicKeyPem, expectedProductId, revokedList = []) {
  const [prefix, p64, s64] = token.split(".");
  if (prefix !== "LM1") return false;
  const payloadBuf = Buffer.from(p64, "base64url");
  if (!crypto.verify(null, payloadBuf, publicKeyPem, Buffer.from(s64, "base64url"))) return false;
  const claims = JSON.parse(payloadBuf.toString("utf8"));
  const now = Math.floor(Date.now() / 1000);
  if (claims.nbf && now + 60 < claims.nbf) return false;
  if (!claims.exp || now > claims.exp + 60) return false;
  if (claims.productId !== expectedProductId) return false;
  if (!claims.maxSeats || !claims.jti || revokedList.includes(claims.jti)) return false;
  return claims;
}`,
    },
  };

  if (scenario && scenario !== "all" && all[scenario]) {
    return { ok: true, scenario, fixturesCount: 1, fixtures: { [scenario]: all[scenario] } };
  }
  return { ok: true, scenario: "all", fixturesCount: Object.keys(all).length, fixtures: all };
}

export function getSampleAudit(scenario = "unsigned_uuid_and_client_secret") {
  const fx = generateLicenseFixtures({ scenario: scenario === "all" ? "unsigned_uuid_and_client_secret" : scenario });
  const key = Object.keys(fx.fixtures)[0];
  const item = fx.fixtures[key];
  return {
    scenario: key,
    ...auditLicenseImplementation({ codeText: item.codeText, token: item.token }),
  };
}

export function getSampleMint() {
  return mintSignedLicense({
    productId: "sovereign-cli-pro",
    tier: "pro",
    customer: "founder@acme.dev",
    maxSeats: 3,
    validDays: 365,
  });
}

export function getSampleVerify() {
  const minted = getSampleMint();
  return {
    ...verifySignedLicense({
      licenseKey: minted.licenseKey,
      publicKeyPem: minted.publicKeyPem,
      expectedProduct: "sovereign-cli-pro",
    }),
    licenseKey: minted.licenseKey,
  };
}
