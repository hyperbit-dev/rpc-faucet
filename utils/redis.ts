import { createClient } from "redis";
import { Repository, Schema } from "redis-om";

type RedisConfig = {
  host: string;
  port: string;
  user: string;
  password: string;
};

const REQUIRED_ENV = [
  "REDIS_HOST",
  "REDIS_PORT",
  "REDIS_USER",
  "REDIS_PASSWORD",
  "REDIS_FAUCET_ID",
] as const;

function redisConfig(): RedisConfig {
  const missing = REQUIRED_ENV.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required env vars: ${missing.join(", ")}`);
  }
  return {
    host: process.env.REDIS_HOST!,
    port: process.env.REDIS_PORT!,
    user: process.env.REDIS_USER!,
    password: process.env.REDIS_PASSWORD!,
  };
}

export const faucetSchema = new Schema("faucet", {
  ipAddress: { type: "string" },
  faucetId: { type: "string" },
  windowStart: { type: "number" },
  amount: { type: "number" },
});

let repositoryPromise: Promise<Repository> | null = null;

export default function getRedisFaucet(): Promise<Repository> {
  if (!repositoryPromise) {
    repositoryPromise = (async () => {
      const config = redisConfig();
      const url = `redis://${encodeURIComponent(config.user)}:${encodeURIComponent(config.password)}@${config.host}:${config.port}`;
      const redis = createClient({ url });

      redis.on("error", (err) => console.error("Redis client error:", err));

      if (!redis.isOpen) {
        await redis.connect();
      }

      const repository = new Repository(faucetSchema, redis);
      await repository.createIndex();
      return repository;
    })();
    // Allow retry on next call if the initial connection failed.
    repositoryPromise.catch(() => {
      repositoryPromise = null;
    });
  }
  return repositoryPromise;
}
