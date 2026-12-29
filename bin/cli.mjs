#!/usr/bin/env node
import fs from "node:fs";
import readline from "node:readline";
import {
  auditLicenseImplementation,
  calculateLicensingTco,
  generateLicenseFixtures,
  getSampleAudit,
  getSampleMint,
  getSampleVerify,
  mintSignedLicense,
  verifySignedLicense,
} from "../src/licenseEngine.js";
import { handleMcpRequest } from "../src/mcp.js";

const args = process.argv.slice(2);

function getArg(flag, fallback = null) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith("--")) return args[idx + 1];
  return fallback;
}

if (args.includes("--stdio")) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const rpc = JSON.parse(trimmed);
      const reply = await handleMcpRequest(rpc);
      if (reply !== null) process.stdout.write(`${JSON.stringify(reply)}\n`);
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } })}\n`
      );
    }
  });
} else if (args.includes("--audit")) {
  const target = getArg("--audit");
  if (args.includes("--sample") || !target) {
    const out = getSampleAudit("unsigned_uuid_and_client_secret");
    console.log(JSON.stringify(out, null, 2));
    if (out.verdict === "BLOCK") process.exitCode = 1;
  } else {
    const text = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : target;
    const out = auditLicenseImplementation({ codeText: text, token: text.includes(".") ? text : "" });
    console.log(JSON.stringify(out, null, 2));
    if (out.verdict === "BLOCK") process.exitCode = 1;
  }
} else if (args.includes("--mint")) {
  if (args.includes("--sample")) {
    console.log(JSON.stringify(getSampleMint(), null, 2));
  } else {
    console.log(
      JSON.stringify(
        mintSignedLicense({
          productId: getArg("--product", "sovereign-cli-pro"),
          tier: getArg("--tier", "pro"),
          customer: getArg("--customer", "buyer@acme.dev"),
          maxSeats: Number(getArg("--seats", "3")),
          validDays: Number(getArg("--days", "365")),
        }),
        null,
        2
      )
    );
  }
} else if (args.includes("--verify")) {
  if (args.includes("--sample")) {
    console.log(JSON.stringify(getSampleVerify(), null, 2));
  } else {
    const licenseKey = getArg("--key", "");
    const pubPath = getArg("--pub", "");
    const publicKeyPem = pubPath && fs.existsSync(pubPath) ? fs.readFileSync(pubPath, "utf8") : pubPath;
    console.log(JSON.stringify(verifySignedLicense({ licenseKey, publicKeyPem, expectedProduct: getArg("--product", null) }), null, 2));
  }
} else if (args.includes("--tco")) {
  console.log(
    JSON.stringify(
      calculateLicensingTco({
        priceUsd: Number(getArg("--price", "29")),
        monthlySales: Number(getArg("--sales", "200")),
        activeMachines: Number(getArg("--machines", "1200")),
      }),
      null,
      2
    )
  );
} else if (args.includes("--fixtures")) {
  console.log(JSON.stringify(generateLicenseFixtures({ scenario: getArg("--fixtures", "all") }), null, 2));
} else {
  console.log(`LicenseMint x402 CLI (https://licensemint.psyverse.fun)
Usage:
  licensemint-x402 --stdio
  licensemint-x402 --audit --sample
  licensemint-x402 --audit <file-or-code>
  licensemint-x402 --mint --sample
  licensemint-x402 --mint --product my-cli --seats 3 --days 365
  licensemint-x402 --verify --sample
  licensemint-x402 --tco --price 29 --sales 200
  licensemint-x402 --fixtures`);
}
