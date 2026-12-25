import { redis } from "../config/redis.js";

const PREFIX = "nutriveda:";

/** Returns the saved copy if there is one. Otherwise runs `load` and keeps the result for `seconds`. */
export const cached = async <T>(key: string, seconds: number, load: () => Promise<T>): Promise<T> => {
    if (!redis) return load();
    const hit = await redis.get(PREFIX + key).catch(() => null);
    if (hit) return JSON.parse(hit) as T;
    const value = await load();
    await redis.set(PREFIX + key, JSON.stringify(value), "EX", seconds).catch(() => null);
    return value;
};

/** Forgets every saved copy whose key starts with one of the prefixes. If Redis is down they expire by themselves. */
export const clearCache = async (...prefixes: string[]) => {
    if (!redis) return;
    try {
        for (const prefix of prefixes) {
            for await (const keys of redis.scanStream({ match: PREFIX + prefix + "*" })) {
                if (keys.length > 0) await redis.del(keys);
            }
        }
    } catch {
        return;
    }
};
