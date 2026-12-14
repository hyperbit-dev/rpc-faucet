import Client from "@hyperbitjs/rpc";

const rpcClient = new Client({
  url: process.env.RPC_HOST!,
  username: process.env.RPC_USER!,
  password: process.env.RPC_PASSWORD!,
});

/**
 * @hyperbitjs/rpc@0.3 `request()` never rejects: transport/HTTP failures
 * resolve to `{code, data, message, name, status}` and JSON-RPC error
 * envelopes resolve to `{result, error: {code, message}}`. This returns the
 * failure message for either shape, or null for a successful result.
 */
export function rpcFailureMessage(result: unknown): string | null {
  if (typeof result !== "object" || result === null) {
    return null;
  }
  const res = result as Record<string, unknown>;

  if (res.error && typeof res.error === "object") {
    const rpcError = res.error as { message?: unknown };
    return String(rpcError.message ?? "RPC request failed");
  }
  if ("status" in res && "code" in res) {
    return String(res.message ?? "RPC request failed");
  }
  return null;
}

export default rpcClient;
