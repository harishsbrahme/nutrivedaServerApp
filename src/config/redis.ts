import "dotenv/config";
import { Redis } from "ioredis";

// The cache is optional: without REDIS_URL the server reads straight from MongoDB.
// Commands fail at once while Redis is down, so a Redis problem never slows or breaks a request.
export const redis = process.env.REDIS_URL
    ? new Redis(process.env.REDIS_URL, {
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          retryStrategy: (attempt) => Math.min(attempt * 1000, 30000),
      })
    : null;

let warned = false;
redis?.on("error", (error) => {
    if (!warned) console.error("Redis is not reachable, reading from MongoDB instead:", error.message);
    warned = true;
});
redis?.on("ready", () => {
    warned = false;
    console.log("Redis connected");
});
