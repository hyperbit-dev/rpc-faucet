import { Entity, EntityId } from "redis-om";
import getRedisFaucet from "./redis";

const FAUCET_ID = process.env.REDIS_FAUCET_ID;

function assertConfigured() {
  if (!FAUCET_ID) {
    throw new Error("REDIS_FAUCET_ID is not configured");
  }
}

export async function findFaucetRecord(ipAddress: string): Promise<Entity | null> {
  assertConfigured();
  const repository = await getRedisFaucet();
  return repository
    .search()
    .where("ipAddress")
    .equals(ipAddress)
    .and("faucetId")
    .equals(FAUCET_ID!)
    .return.first();
}

/**
 * Adds a completed payout to the IP's rate-limit record.
 *
 * The first payout opens a fixed window (`windowStart` = now, TTL =
 * `ttlSeconds`); later payouts inside the window only increase `amount`.
 * The window is not extended by subsequent payouts, so the record expires
 * on schedule and the IP starts fresh.
 */
export async function recordPayout(
  ipAddress: string,
  amount: number,
  ttlSeconds: number
) {
  assertConfigured();
  const repository = await getRedisFaucet();
  const existing = await findFaucetRecord(ipAddress);

  if (existing) {
    existing.amount = Number(existing.amount) + amount;
    await repository.save(existing);
    return existing;
  }

  const created = await repository.save({
    ipAddress,
    faucetId: FAUCET_ID,
    windowStart: Date.now(),
    amount,
  });
  await repository.expire(created[EntityId] as string, ttlSeconds);
  return created;
}
