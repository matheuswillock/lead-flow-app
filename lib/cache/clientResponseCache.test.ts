import { beforeEach, describe, expect, test } from "bun:test";
import {
  getOrFetchClientCache,
  invalidateClientCache,
  readClientCache,
  writeClientCache,
} from "./clientResponseCache";

describe("clientResponseCache", () => {
  beforeEach(() => {
    invalidateClientCache();
  });

  test("stores and reads cached values within TTL", () => {
    writeClientCache("health-plans:u1:t1", [{ id: "hp1", name: "Unimed" }]);
    const cached = readClientCache<Array<{ id: string; name: string }>>("health-plans:u1:t1", 60_000);
    expect(cached).toEqual([{ id: "hp1", name: "Unimed" }]);
  });

  test("returns null when TTL is negative or expired", () => {
    writeClientCache("health-plans:u1:t1", [{ id: "hp1" }]);
    const expired = readClientCache("health-plans:u1:t1", -1);
    expect(expired).toBeNull();
  });

  test("deduplicates concurrent in-flight fetches for the same key", async () => {
    let fetchCount = 0;
    const fetcher = async () => {
      fetchCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { ok: true };
    };

    const [first, second] = await Promise.all([
      getOrFetchClientCache("dedupe-key", fetcher, { ttlMs: 60_000 }),
      getOrFetchClientCache("dedupe-key", fetcher, { ttlMs: 60_000 }),
    ]);

    expect(fetchCount).toBe(1);
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
  });

  test("invalidates only keys matching prefix", () => {
    writeClientCache("health-plans:u1", ["a"]);
    writeClientCache("profile-tz:u1", "America/Sao_Paulo");

    invalidateClientCache("health-plans:");

    expect(readClientCache<string[]>("health-plans:u1", 60_000)).toBeNull();
    expect(readClientCache<string>("profile-tz:u1", 60_000)).toBe("America/Sao_Paulo");
  });
});
