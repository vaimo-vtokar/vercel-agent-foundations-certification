/**
 * The admin agent's long-term memory.
 *
 * One text file per store employee in the admin sandbox.
 * Helpers can be called only from workflow steps.
 * Nothing here deletes memory except `clearMemory`.
 */

import { ADMIN_PASSWORD } from "./admin-auth";
import { readSandboxFile, runScript } from "./sandbox";

const MEMORY_DIR = "/vercel/sandbox/memories";
const USER_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

const MAX_MEMORY_CHARS = 5_000;

export const MAX_FACT_CHARS = 200;

export type SaveResult =
  | { status: "ok"; fact: string }
  | { status: "duplicate"; fact: string }
  | { status: "rejected"; message: string }
  | { status: "full"; message: string };

function memoryPath(userId: string) {
  if (!USER_ID.test(userId)) {
    throw new Error("Invalid memory user id.");
  }

  return `${MEMORY_DIR}/${userId}.md`;
}

async function runOrThrow(script: string, args: string[]) {
  const { exitCode, stderr } = await runScript(script, args);

  if (exitCode !== 0) {
    throw new Error(`Memory command failed: ${stderr}`);
  }
}

const PRIVATE_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /[^\s@]+@[^\s@]+\.[a-z]{2,}/i, reason: "It contains an email address." },
  {
    // International (+48 600 700 800) or US style (555-123-4567).
    pattern: /\+\d(?:[\s().-]*\d){7,14}|(?<!\d)\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/,
    reason: "It contains a phone number.",
  },
  { pattern: /\b\d{3}-\d{2}-\d{4}\b/, reason: "It contains a social security number." },
  {
    pattern: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/,
    reason: "It contains a bank account number.",
  },
  {
    pattern: /\b(?:password|passcode|passphrase|api[ _-]?key|secret|token)\s*(?:is|=|:)\s*\S/i,
    reason: "It contains a password or key.",
  },
  {
    // Known key prefixes, JWTs, and long strings that mix letters and digits.
    pattern:
      /\b(?:sk|pk|rk|vck|ghp|gho|xox[a-z])[-_][\w-]{8,}|\bgithub_pat_\w+|\bAKIA[A-Z0-9]{16}\b|\beyJ[\w-]{10,}|\b(?=[a-z_]*\d)(?=[\d_]*[a-z])\w{24,}\b/i,
    reason: "It contains a key or token.",
  },
];

function isCardNumber(text: string): boolean {
  const digits = text.replace(/\D/g, "").split("").toReversed().map(Number);
  const sum = digits.reduce((total, digit, index) => {
    const value = index % 2 === 1 ? digit * 2 : digit;

    return total + (value > 9 ? value - 9 : value);
  }, 0);

  return sum % 10 === 0;
}

/**
 * Prevent private data to be stored in memory.
 */
function findPrivateData(fact: string): string | null {
  const ownSecrets = [ADMIN_PASSWORD, process.env.BYPASS_SECRET];

  if (
    ownSecrets.some((secret) => {
      return secret && fact.includes(secret);
    })
  ) {
    return "It contains a password or key.";
  }

  const longNumbers = fact.match(/(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g) ?? [];

  if (longNumbers.some(isCardNumber)) {
    return "It contains a card number.";
  }

  const match = PRIVATE_PATTERNS.find(({ pattern }) => {
    return pattern.test(fact);
  });

  return match?.reason ?? null;
}

export async function readMemory(userId: string): Promise<string> {
  return (await readSandboxFile(memoryPath(userId)))?.trim() ?? "";
}

export async function saveFact(userId: string, text: string): Promise<SaveResult> {
  const fact = text.replace(/\s+/g, " ").trim();
  const privateData = findPrivateData(fact);

  if (privateData) {
    return { status: "rejected", message: privateData };
  }

  const memory = await readMemory(userId);
  const line = `- ${new Date().toISOString().slice(0, 10)}: ${fact}`;
  const isKnown = memory.split("\n").some((saved) => {
    return saved.replace(/^- \S+: /, "").toLowerCase() === fact.toLowerCase();
  });

  if (isKnown) {
    return { status: "duplicate", fact };
  }

  if (memory.length + line.length + 1 > MAX_MEMORY_CHARS) {
    return { status: "full", message: "Memory is full. Nothing was saved or removed." };
  }

  // Appending keeps both facts when two are saved at the same time.
  await runOrThrow('mkdir -p "$1" && printf "%s\\n" "$3" >> "$2"', [
    MEMORY_DIR,
    memoryPath(userId),
    line,
  ]);

  return { status: "ok", fact };
}

export async function clearMemory(userId: string) {
  await runOrThrow('rm -f "$1"', [memoryPath(userId)]);
}
