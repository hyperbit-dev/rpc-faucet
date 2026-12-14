import { findFaucetRecord, recordPayout } from "@/utils/faucet";
import rpcClient, { rpcFailureMessage } from "@/utils/rpc";
import { NextRequest } from "next/server";

const PAYOUT_AMOUNT = Number(process.env.PAYOUT_AMOUNT ?? 0);
const PAYOUT_LIMIT = Number(process.env.PAYOUT_LIMIT ?? 0);
const PAYOUT_WINDOW_MS = Number(
  process.env.PAYOUT_INTERVAL ?? 24 * 60 * 60 * 1000
);
const WINDOW_TTL_SECONDS = Math.max(1, Math.ceil(PAYOUT_WINDOW_MS / 1000));

function clientIpAddress(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  return (
    forwarded?.split(",")[0]?.trim() ||
    req.ip ||
    req.headers.get("x-real-ip") ||
    // Shared bucket for clients with no IP headers: rate limiting still
    // applies, it just applies collectively.
    "unknown"
  );
}

export async function POST(req: NextRequest) {
  let address: unknown;
  let captcha: unknown;
  try {
    ({ address, captcha } = await req.json());
  } catch {
    return Response.json(
      { message: "Unprocessable request, invalid JSON body" },
      { status: 422 }
    );
  }

  if (
    typeof address !== "string" ||
    !address ||
    typeof captcha !== "string" ||
    !captcha
  ) {
    return Response.json(
      { message: "Unprocessable request, please provide the required fields" },
      { status: 422 }
    );
  }

  if (!PAYOUT_AMOUNT || !PAYOUT_LIMIT || !PAYOUT_WINDOW_MS) {
    return Response.json(
      { message: "Faucet is not configured" },
      { status: 500 }
    );
  }

  const ipAddress = clientIpAddress(req);
  const record = await findFaucetRecord(ipAddress);

  if (record && Number(record.amount) >= PAYOUT_LIMIT) {
    const windowEndsAt = Number(record.windowStart) + PAYOUT_WINDOW_MS;
    const hoursLeft = Math.max(
      1,
      Math.ceil((windowEndsAt - Date.now()) / 3_600_000)
    );
    return Response.json(
      { message: `Limit reached. Please come back in ${hoursLeft} hours.` },
      { status: 400 }
    );
  }

  try {
    const captchaValidation = await fetch(
      `https://www.google.com/recaptcha/api/siteverify?secret=${process.env.RECAPTCHA_SECRET_KEY}&response=${encodeURIComponent(captcha)}`,
      { method: "POST" }
    ).then((res) => res.json());

    if (!captchaValidation.success) {
      return Response.json(
        { message: "Unprocessable request, invalid captcha code" },
        { status: 422 }
      );
    }

    const paid = record
      ? Math.min(PAYOUT_AMOUNT, PAYOUT_LIMIT - Number(record.amount))
      : PAYOUT_AMOUNT;

    const result = await rpcClient.request("sendtoaddress", {
      address,
      amount: paid,
    });
    const failure = rpcFailureMessage(result);
    if (failure) {
      return Response.json({ message: failure }, { status: 500 });
    }

    await recordPayout(ipAddress, paid, WINDOW_TTL_SECONDS);

    return Response.json({ transactionId: result, amount: paid }, { status: 200 });
  } catch (e) {
    console.error("Faucet payout failed:", e);
    return Response.json(
      { message: e instanceof Error ? e.message : "Payout failed" },
      { status: 500 }
    );
  }
}
