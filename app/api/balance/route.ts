import rpcClient, { rpcFailureMessage } from "@/utils/rpc";

const PAYOUT_INTERVAL_MS = Number(
  process.env.PAYOUT_INTERVAL ?? 24 * 60 * 60 * 1000
);

export async function GET() {
  try {
    const balanceResult = await rpcClient.request("getbalance", {});
    if (rpcFailureMessage(balanceResult)) {
      return Response.error();
    }

    // Wallet address and recent transactions are informational; their RPCs
    // are not supported by every node version, so don't fail the whole
    // endpoint when they error.
    const [addressResult, transactionsResult] = await Promise.all([
      rpcClient.request("getaccountaddress", { account: "" }),
      rpcClient.request("listtransactions", { count: 5 }),
    ]);
    if (rpcFailureMessage(addressResult)) {
      console.warn("getaccountaddress unavailable:", addressResult);
    }
    if (rpcFailureMessage(transactionsResult)) {
      console.warn("listtransactions unavailable:", transactionsResult);
    }

    return Response.json({
      balance: balanceResult,
      address: rpcFailureMessage(addressResult) ? null : addressResult,
      transactions: rpcFailureMessage(transactionsResult)
        ? null
        : transactionsResult,
      payoutIntervalMs: PAYOUT_INTERVAL_MS,
    });
  } catch {
    return Response.error();
  }
}
