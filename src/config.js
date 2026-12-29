export const PORT = Number(process.env.PORT || 3000);
export const SERVICE_ID = "io.github.gewenbo01-debug/licensemint-x402";
export const SERVICE_NAME = "LicenseMint x402";
export const SERVICE_VERSION = "1.0.0";
export const CANONICAL_URL = "https://licensemint.psyverse.fun";
export const HUB_URL = "https://sovereign-ai.psyverse.fun";
export const PAYMENT_PORTAL = "https://psyverse.fun/payment";
export const PAYPAL_URL = "https://paypal.me/gewenbo888/19";
export const GITHUB_REPO_URL = "https://github.com/gewenbo01-debug/licensemint-x402";
export const GLAMA_CONNECTOR_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/licensemint-x402";
export const GLAMA_BADGE_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/licensemint-x402/badges/score.svg";

export const PAY_TO_ADDRESS = "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || "https://facilitator.payai.network";

export const LICENSE_SIGNING_SECRET =
  process.env.LICENSE_SIGNING_SECRET || "licensemint-x402-v1-hmac-signing-key-gewenbo";

export const PRICING = {
  auditUsd: 0.002,
  auditAtomic: "2000",
  mintUsd: 0.003,
  mintAtomic: "3000",
  verifyUsd: 0.002,
  verifyAtomic: "2000",
  fixturesUsd: 0.002,
  fixturesAtomic: "2000",
  kitUsd: 19,
};

export const EVM_PAYMENT_CHAINS = {
  base: {
    id: "base",
    chainId: 8453,
    name: "Base Mainnet",
    rpc: process.env.BASE_RPC_URL || "https://base-rpc.publicnode.com",
    tokens: { USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
    decimals: 6,
    explorer: "https://basescan.org/tx/",
  },
  arbitrum: {
    id: "arbitrum",
    chainId: 42161,
    name: "Arbitrum One",
    rpc: process.env.ARBITRUM_RPC_URL || "https://arbitrum-one-rpc.publicnode.com",
    tokens: {
      USDC: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
      USDT: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
    },
    decimals: 6,
    explorer: "https://arbiscan.io/tx/",
  },
  polygon: {
    id: "polygon",
    chainId: 137,
    name: "Polygon PoS",
    rpc: process.env.POLYGON_RPC_URL || "https://polygon-bor-rpc.publicnode.com",
    tokens: {
      USDC: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
      USDT: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
    },
    decimals: 6,
    explorer: "https://polygonscan.com/tx/",
  },
  ethereum: {
    id: "ethereum",
    chainId: 1,
    name: "Ethereum Mainnet",
    rpc: process.env.ETH_RPC_URL || "https://ethereum-rpc.publicnode.com",
    tokens: {
      USDC: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      USDT: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    },
    decimals: 6,
    explorer: "https://etherscan.io/tx/",
  },
  optimism: {
    id: "optimism",
    chainId: 10,
    name: "Optimism",
    rpc: process.env.OPTIMISM_RPC_URL || "https://mainnet.optimism.io",
    tokens: {
      USDC: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
      USDT: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58",
    },
    decimals: 6,
    explorer: "https://optimistic.etherscan.io/tx/",
  },
};

export const SAMPLE_SCENARIOS = [
  { mode: "audit", scenario: "unsigned_uuid_and_client_secret", label: "Client-Side HMAC Secret + Unsigned UUID + alg:none (BLOCK)" },
  { mode: "audit", scenario: "cross_product_and_no_seats", label: "Missing productId Binding + Uncapped Seats (BLOCK)" },
  { mode: "mint", scenario: "ed25519_pro_license", label: "Mint Real Ed25519 Offline-Verifiable License + Verifier Snippet" },
  { mode: "verify", scenario: "ed25519_pro_license", label: "Verify Signed LM1 License Payload in <1ms" },
  { mode: "tco", scenario: "saas_29_200_sales", label: "Calculate Gumroad vs LemonSqueezy vs Keygen vs Ed25519 Savings" },
  { mode: "audit", scenario: "clean_ed25519_offline", label: "Hardened Ed25519 Offline Verifier + Revocation Nonce (ALLOW)" },
];

export const LICENSEMINT_GUIDES = [
  {
    slug: "keygen-sh-free-self-hosted-alternative",
    title: "Keygen.sh Self-Hosted Alternative: Zero-DB Ed25519 License Keys",
    description:
      "Replace $29-$99/mo hosted licensing servers with sub-1ms Ed25519 offline-verifiable license keys, product scoping, seat caps, and signed revocation lists.",
    summary:
      "Hosted licensing APIs charge $29-$99/mo and force every CLI, Electron app, or MCP tool to phone home over HTTPS on startup, while an Ed25519-signed token embeds tier, expiry, productId, and seat caps directly inside the key.",
    competitor: "Keygen.sh / Cryptlex ($29-$99/mo SaaS)",
    competitorRule:
      "Choose Keygen.sh if you are an enterprise organization requiring a managed admin portal with floating seat leases across 50,000 nodes; choose LicenseMint Ed25519 keys when you want $0/mo fixed fees, air-gapped offline verification, and zero vendor lock-in.",
    pitfalls: [
      "Shipping plain random UUIDv4 keys that require a hosted database lookup on every user CLI command.",
      "Putting an HMAC-SHA256 signing secret inside a distributed Node CLI or Electron renderer where anyone can extract it and mint infinite keys.",
      "Omitting productId or tier claims so a $9 starter license unlocks a $299 pro suite.",
    ],
    rows: [
      ["Monthly SaaS Cost", "$0/mo self-hosted (MIT kit $19 or $0.002/call)", "$29-$99/mo recurring subscription"],
      ["Verification Latency", "< 1ms local Ed25519 crypto.verify", "120-450ms network roundtrip + single point of failure"],
      ["Air-Gapped & CLI Support", "Works 100% offline with embedded public key", "Fails or blocks users when license server is down"],
    ],
    faqs: [
      {
        q: "How can an app verify a license key offline without calling a database?",
        a: "The server signs the JSON entitlement payload (productId, tier, exp, maxSeats, jti) with a private Ed25519 key; the shipped CLI or desktop app embeds only the public key and verifies the signature locally in under 1ms.",
      },
      {
        q: "How do I revoke refunded keys without a live database call on every run?",
        a: "Embed a unique jti nonce in every key and ship a tiny signed revocation JSON list (or check a cached CDN CRL once per 24h with graceful offline fallback).",
      },
    ],
  },
  {
    slug: "offline-ed25519-license-keys-nodejs",
    title: "Offline Ed25519 License Keys in Node.js Without Third-Party Dependencies",
    description:
      "Use Node.js built-in node:crypto Ed25519 signatures to mint, verify, and scope software licenses in <1ms without npm packages or external auth servers.",
    summary:
      "Node 20+ includes native Ed25519 signing and verification in node:crypto, eliminating bloated JWT libraries and preventing alg:none or HS256/RS256 key-confusion bugs.",
    competitor: "Generic JWT Libraries (jsonwebtoken / jose)",
    competitorRule:
      "Choose full JOSE stacks if you must interoperate with third-party OIDC identity providers; choose raw Ed25519 LM1 tokens for software licenses where compact size, strict algorithm pinning, and zero dependencies matter.",
    pitfalls: [
      "Calling jwt.decode() without verifying the signature or allowing alg: none headers.",
      "Using symmetric HS256 inside client software, which exposes the signing key to every customer.",
      "Forgetting to pin algorithms: ['Ed25519'] and checking exp/nbf timestamps.",
    ],
    rows: [
      ["Dependencies", "0 npm packages (built-in node:crypto)", "Multiple transitive dependencies"],
      ["Algorithm Confusion Risk", "Immune — verifies strictly with Ed25519 public key", "Vulnerable if verify() accepts dynamic header alg"],
      ["Token Format", "LM1.<base64url-payload>.<base64url-sig>", "Verbose multi-header JWT"],
    ],
    faqs: [
      {
        q: "Why is Ed25519 safer than HMAC-SHA256 for client-side license checks?",
        a: "With HMAC, the verification key is identical to the signing key, so shipping it inside a CLI or desktop app lets anyone mint forged keys; Ed25519 ships only the read-only public key.",
      },
      {
        q: "How fast is Ed25519 verification in Node.js?",
        a: "Native OpenSSL-backed crypto.verify(null, payload, publicKey, signature) executes in roughly 0.1ms to 0.4ms per check.",
      },
    ],
  },
  {
    slug: "gumroad-vs-self-hosted-license-delivery",
    title: "Gumroad 10% + $0.50 vs Self-Hosted Ed25519 License Key Delivery",
    description:
      "Exact fee math comparing Gumroad (10% + $0.50), LemonSqueezy (5% + $0.50), Stripe + LicenseMint, and Base USDC 0% checkout across indie dev volumes.",
    summary:
      "Selling 200 developer licenses at $29/mo on Gumroad surrenders $680/mo in platform cuts alone, whereas Stripe + Ed25519 keeps $420+/mo extra and Base USDC keeps the full $5,800.",
    competitor: "Gumroad / LemonSqueezy Merchant Platforms",
    competitorRule:
      "Choose Gumroad or LemonSqueezy if you want zero tax/VAT admin on day one before your first 10 sales; switch to Stripe or Base USDC + Ed25519 once monthly revenue crosses $500/mo and fee drag exceeds $50/mo.",
    pitfalls: [
      "Assuming Gumroad's built-in license verification protects offline tools without cryptographic signatures.",
      "Paying 10% + $0.50 on $19 micro-kits ($2.40 fee per sale = 12.6% effective tax).",
      "Tightly coupling customer entitlements to one MoR's proprietary UUID API so migrating breaks existing buyers.",
    ],
    rows: [
      ["$19 Kit Fee Drag (200 sales)", "$480 lost on Gumroad / $290 on LemonSqueezy", "$170 on Stripe or $0 on Base USDC"],
      ["Key Portability", "Vendor-locked API UUIDs", "Self-owned Ed25519 keys portable across Stripe, PayPal & USDC"],
      ["Setup Time", "Manual dashboard product rules", "Instant POST /api/license/mint-signed or $19 MIT kit"],
    ],
    faqs: [
      {
        q: "How much does Gumroad charge on a $19 digital developer kit?",
        a: "At 10% + $0.50 (plus payment processing), Gumroad deducts at least $2.40 per $19 sale (12.6%), whereas Base USDC deducts $0.",
      },
      {
        q: "Can one Ed25519 key format work across Stripe, PayPal, and Base USDC?",
        a: "Yes. Every payment webhook simply calls the same Ed25519 mint function and returns an identical LM1 token to the buyer.",
      },
    ],
  },
  {
    slug: "stripe-webhook-to-license-key-zero-db",
    title: "Stripe Webhook to Signed License Key Without a Database",
    description:
      "Turn Stripe checkout.session.completed, PayPal IPN, or Base USDC Transfer events into instant signed LM1 license keys without maintaining activation tables.",
    summary:
      "You can issue cryptographically verifiable pro licenses directly inside a stateless webhook handler using your private Ed25519 key stored as a single environment variable.",
    competitor: "Full SaaS Licensing Backends + Postgres",
    competitorRule:
      "Choose a relational license table if you sell floating per-seat enterprise pools with dynamic deactivations; choose stateless Ed25519 webhook minting for indie SaaS, developer kits, and MCP servers.",
    pitfalls: [
      "Failing to verify Stripe-Signature or on-chain ERC-20 Transfer logs before minting a license.",
      "Generating sequential keys like LIC-0001, LIC-0002 that competitors can enumerate.",
      "Skipping productId and customer email binding inside the signed payload.",
    ],
    rows: [
      ["Database Tables Needed", "0 tables required for verification", "3-5 tables (keys, activations, machines, webhooks)"],
      ["Cold-Start Resilience", "Stateless Edge/Serverless friendly", "Subject to DB connection-pool exhaustion"],
      ["Auditability", "POST /api/license/audit checks 10 security rules", "Manual webhook code review"],
    ],
    faqs: [
      {
        q: "Does stateless webhook minting support trial expiry and pro tiers?",
        a: "Yes. Store tier, exp (Unix epoch), maxSeats, and productId inside the signed JSON payload so your app enforces upgrades and renewals locally.",
      },
      {
        q: "Where do I get a working Stripe/USDC webhook-to-license starter?",
        a: "POST /api/license/mint-signed returns a live keypair and verifier snippet for $0.003 Base USDC, or grab the 7-file $19 MIT kit.",
      },
    ],
  },
  {
    slug: "prevent-license-key-sharing-machine-fingerprint",
    title: "Prevent License Key Sharing with Deterministic Machine Binding & Seat Caps",
    description:
      "Enforce maxSeats, productId scoping, clock-skew tolerance, and deterministic machineId hashes without invasive telemetry or phone-home lockouts.",
    summary:
      "Unlimited seat keys leak onto coupon forums within days, while overly aggressive hardware locking alienates CI/CD and Docker users unless seats and machine hashes are scoped cleanly.",
    competitor: "Invasive Kernel/Hardware DRM",
    competitorRule:
      "Choose hardware dongles or kernel DRM only for high-value CAD/audio plugins; choose lightweight SHA-256 machineId + maxSeats claims with CI override tokens for developer software.",
    pitfalls: [
      "Issuing keys with no maxSeats or machineId claim so one key activates 1,000 CI runners.",
      "Hashing volatile network MAC addresses that break whenever a developer switches Wi-Fi or VPN.",
      "Disabling clock-skew tolerance so a 30-second NTP drift invalidates paid users.",
    ],
    rows: [
      ["Seat Enforcement", "Explicit maxSeats + optional SHA-256 machineId claim", "Honor system or full phone-home block"],
      ["Privacy Posture", "One-way truncated SHA-256 fingerprint, zero PII telemetry", "Collects IP, MAC & hostname logs"],
      ["Audit Gate", "Rule LIC-06 flags uncapped seat tokens automatically", "Undetected until piracy spike"],
    ],
    faqs: [
      {
        q: "What should a machineId hash include for developer CLIs?",
        a: "Use a stable one-way SHA-256 of os.hostname() + platform + CPU model (or explicit CI license seat claim) rather than volatile Wi-Fi MAC addresses.",
      },
      {
        q: "How can AI agents test our licensing code automatically?",
        a: "Connect Claude Code, Cursor, or OpenClaw to https://licensemint.psyverse.fun/mcp or run npx -y github:gewenbo01-debug/licensemint-x402 --audit --sample.",
      },
    ],
  },
];
