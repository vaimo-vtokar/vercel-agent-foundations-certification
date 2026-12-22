/**
 * The admin agent's Vercel Sandbox: one named, persistent microVM where it
 * computes over fetched store data. Call these helpers only from workflow
 * steps, and never pass secrets into the sandbox.
 */

import { Sandbox } from "@vercel/sandbox";

const SANDBOX_NAME = "ship-it-shop-admin-workspace";
const SANDBOX_PERSISTENT = true;
const SESSION_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
const COMMAND_TIMEOUT_MS = 60 * 1000; // 1 minute
const NETWORK_POLICY = "deny-all";
const KEEP_LAST_SNAPSHOTS = { count: 1, expiration: 0 };

const SCRIPT_WORKSPACE_DIR = "/vercel/sandbox/workspace";
const SANDBOX_DATA_DIR = `${SCRIPT_WORKSPACE_DIR}/memories`;
const SANDBOX_DATA_MAX_AGE_MINUTES = 60; // 1 hour

function openSandbox() {
  return Sandbox.getOrCreate({
    name: SANDBOX_NAME,
    persistent: SANDBOX_PERSISTENT,
    timeout: SESSION_TIMEOUT_MS,
    networkPolicy: NETWORK_POLICY,
    keepLastSnapshots: KEEP_LAST_SNAPSHOTS,
  });
}

async function getAdminSandbox() {
  try {
    return await openSandbox();
  } catch {
    return openSandbox();
  }
}

export async function saveToSandbox(kind: string, content: string) {
  try {
    const sandbox = await getAdminSandbox();
    const path = `${SANDBOX_DATA_DIR}/${kind}-${Date.now().toString(36)}.json`;

    await sandbox.writeFiles([{ path, content: Buffer.from(content) }]);

    return path;
  } catch (err) {
    console.error("[sandbox] could not save data", err);

    return null;
  }
}

export async function readSandboxFile(path: string): Promise<string | null> {
  const sandbox = await getAdminSandbox();
  const file = await sandbox.readFileToBuffer({ path });

  return file?.toString("utf8") ?? null;
}

export async function runScript(script: string, args: string[] = []) {
  const sandbox = await getAdminSandbox();
  const inWorkspace = `mkdir -p ${SCRIPT_WORKSPACE_DIR} && cd ${SCRIPT_WORKSPACE_DIR} || exit 1\n${script}`;
  const result = await sandbox.runCommand({
    cmd: "bash",
    args: ["-o", "pipefail", "-c", inWorkspace, "bash", ...args],
    timeoutMs: COMMAND_TIMEOUT_MS,
  });
  const [stdout, stderr] = await Promise.all([result.stdout(), result.stderr()]);

  return { exitCode: result.exitCode, stdout, stderr };
}

export async function runCommand(command: string) {
  return runScript(
    `mkdir -p ${SANDBOX_DATA_DIR} && find ${SANDBOX_DATA_DIR} -type f -mmin +${SANDBOX_DATA_MAX_AGE_MINUTES} -delete\n${command}`,
  );
}
