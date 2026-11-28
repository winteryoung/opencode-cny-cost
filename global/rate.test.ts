import { describe, expect, it } from "vitest";
import {
  FALLBACK_CNY_PER_USD,
  RATE_TIMEOUT_MS,
  cacheFilePath,
  fetchCnyPerUsd,
  formatCny,
  loadCnyPerUsd,
  parseCache,
  parseRateResponse,
  readCachedCnyPerUsd,
  serializeCache,
  writeCacheFile,
  type FetchLike,
} from "./rate.ts";

function okResponse(body: unknown): Awaited<ReturnType<FetchLike>> {
  return { ok: true, status: 200, json: async () => body };
}

function cacheRaw(cnyPerUsd: number): string {
  return serializeCache(cnyPerUsd, "2026-11-29T00:00:00.000Z");
}

describe("parseRateResponse", () => {
  it("读取 frankfurter 的 rates.CNY", () => {
    expect(
      parseRateResponse({
        amount: 1,
        base: "USD",
        date: "2026-11-27",
        rates: { CNY: 6.6544 },
      }),
    ).toBe(6.6544);
  });

  it.each([
    ["null", null],
    ["数组", []],
    ["缺少 rates", {}],
    ["rates 不是对象", { rates: 1 }],
    ["缺少 CNY", { rates: { EUR: 0.9 } }],
    ["CNY 是字符串", { rates: { CNY: "6.65" } }],
    ["CNY 为 0", { rates: { CNY: 0 } }],
    ["CNY 为负数", { rates: { CNY: -1 } }],
    ["CNY 为 NaN", { rates: { CNY: Number.NaN } }],
    ["CNY 为 Infinity", { rates: { CNY: Number.POSITIVE_INFINITY } }],
  ])("字段异常视为失败：%s", (_label, body) => {
    expect(parseRateResponse(body)).toBeUndefined();
  });
});

describe("缓存解析", () => {
  it("有效缓存返回汇率", () => {
    expect(parseCache(cacheRaw(6.72))).toEqual({
      cnyPerUsd: 6.72,
      fetchedAt: "2026-11-29T00:00:00.000Z",
    });
  });

  it("fetchedAt 缺失时保留空串，不影响汇率", () => {
    expect(parseCache(JSON.stringify({ cnyPerUsd: 6.7 }))).toEqual({
      cnyPerUsd: 6.7,
      fetchedAt: "",
    });
  });

  it.each([
    ["undefined", undefined],
    ["空串", ""],
    ["纯空白", "  \n"],
    ["损坏 JSON", "{"],
    ["null", "null"],
    ["数组", "[]"],
    ["缺少汇率", JSON.stringify({ fetchedAt: "2026-11-29T00:00:00.000Z" })],
    ["汇率是字符串", JSON.stringify({ cnyPerUsd: "6.65" })],
    ["汇率为 0", JSON.stringify({ cnyPerUsd: 0 })],
    ["汇率为负数", JSON.stringify({ cnyPerUsd: -6.65 })],
    ["汇率非数字", JSON.stringify({ cnyPerUsd: null })],
  ])("非法缓存返回 undefined：%s", (_label, raw) => {
    expect(parseCache(raw)).toBeUndefined();
  });

  it("读缓存文本：缺失、非法、有效", () => {
    expect(readCachedCnyPerUsd(() => undefined)).toBeUndefined();
    expect(readCachedCnyPerUsd(() => "{")).toBeUndefined();
    expect(readCachedCnyPerUsd(() => cacheRaw(6.8))).toBe(6.8);
  });

  it("读缓存抛错时返回 undefined", () => {
    expect(
      readCachedCnyPerUsd(() => {
        throw new Error("读盘失败");
      }),
    ).toBeUndefined();
  });

  it("缓存路径固定在 ~/.local/share/opencode/ 下", () => {
    expect(cacheFilePath("C:\\Users\\tester").replaceAll("\\", "/")).toBe(
      "C:/Users/tester/.local/share/opencode/opencode-cny-cost.json",
    );
  });
});

describe("fetchCnyPerUsd", () => {
  it("返回有效汇率", async () => {
    const rate = await fetchCnyPerUsd(
      async () => okResponse({ rates: { CNY: 6.66 } }),
      RATE_TIMEOUT_MS,
    );
    expect(rate).toBe(6.66);
  });

  it("非 2xx 视为失败", async () => {
    await expect(
      fetchCnyPerUsd(async () => ({
        ok: false,
        status: 503,
        json: async () => ({ rates: { CNY: 6.66 } }),
      })),
    ).rejects.toThrow("503");
  });

  it("响应结构异常视为失败", async () => {
    await expect(
      fetchCnyPerUsd(async () => okResponse({ rates: {} })),
    ).rejects.toThrow("CNY");
  });

  it("fetch 抛错原样失败", async () => {
    await expect(
      fetchCnyPerUsd(async () => {
        throw new Error("断网");
      }),
    ).rejects.toThrow("断网");
  });

  it("超时后拒绝，不等假 fetch 返回", async () => {
    await expect(
      fetchCnyPerUsd(() => new Promise(() => {}), 5),
    ).rejects.toThrow("超时");
  });
});

describe("loadCnyPerUsd 回退链", () => {
  it("拉取成功：用新值并写入缓存", async () => {
    let written: string | undefined;
    const rate = await loadCnyPerUsd({
      fetchImpl: async () => okResponse({ rates: { CNY: 7.1 } }),
      writeCache: (raw) => {
        written = raw;
      },
      readCache: () => cacheRaw(6.65),
      now: () => new Date("2026-11-29T12:34:56.000Z"),
    });

    expect(rate).toBe(7.1);
    expect(written).toBe(
      serializeCache(7.1, "2026-11-29T12:34:56.000Z"),
    );
  });

  it("拉取成功但写缓存失败：仍用新值，不抛错", async () => {
    const rate = await loadCnyPerUsd({
      fetchImpl: async () => okResponse({ rates: { CNY: 7.2 } }),
      writeCache: () => {
        throw new Error("只读目录");
      },
    });
    expect(rate).toBe(7.2);
  });

  it("fetch 抛错：读缓存", async () => {
    const rate = await loadCnyPerUsd({
      fetchImpl: async () => {
        throw new Error("断网");
      },
      readCache: () => cacheRaw(6.88),
      writeCache: () => {
        throw new Error("不应写缓存");
      },
    });
    expect(rate).toBe(6.88);
  });

  it("接口非 2xx：读缓存", async () => {
    const rate = await loadCnyPerUsd({
      fetchImpl: async () => ({
        ok: false,
        status: 500,
        json: async () => ({}),
      }),
      readCache: () => cacheRaw(6.7),
    });
    expect(rate).toBe(6.7);
  });

  it("响应字段异常：读缓存，不写入 NaN", async () => {
    let written = false;
    const rate = await loadCnyPerUsd({
      fetchImpl: async () => okResponse({ rates: { CNY: "oops" } }),
      readCache: () => cacheRaw(6.9),
      writeCache: () => {
        written = true;
      },
    });
    expect(rate).toBe(6.9);
    expect(written).toBe(false);
  });

  it("超时：读缓存", async () => {
    const rate = await loadCnyPerUsd({
      fetchImpl: () => new Promise(() => {}),
      timeoutMs: 5,
      readCache: () => cacheRaw(6.75),
    });
    expect(rate).toBe(6.75);
  });

  it("缓存缺失：回退 6.65", async () => {
    const rate = await loadCnyPerUsd({
      fetchImpl: async () => {
        throw new Error("断网");
      },
      readCache: () => undefined,
    });
    expect(rate).toBe(FALLBACK_CNY_PER_USD);
    expect(rate).toBe(6.65);
  });

  it("缓存非法：回退 6.65", async () => {
    const rate = await loadCnyPerUsd({
      fetchImpl: async () => {
        throw new Error("断网");
      },
      readCache: () => JSON.stringify({ cnyPerUsd: "6.65" }),
    });
    expect(rate).toBe(6.65);
  });

  it("读缓存抛错：回退 6.65", async () => {
    const rate = await loadCnyPerUsd({
      fetchImpl: async () => {
        throw new Error("断网");
      },
      readCache: () => {
        throw new Error("读盘失败");
      },
    });
    expect(rate).toBe(6.65);
  });
});

describe("formatCny", () => {
  it("成本为 0 时整块不显示", () => {
    expect(formatCny(0, 6.65)).toBe("");
  });

  it("非正或非有限成本不显示", () => {
    expect(formatCny(-0.01, 6.65)).toBe("");
    expect(formatCny(Number.NaN, 6.65)).toBe("");
    expect(formatCny(Number.POSITIVE_INFINITY, 6.65)).toBe("");
  });

  it("金额大于 0 且小于 0.01 显示 ¥<0.01", () => {
    expect(formatCny(0.0001, 6.65)).toBe("¥<0.01");
    expect(formatCny(0.001, 6.65)).toBe("¥<0.01");
  });

  it("常规金额保留两位小数", () => {
    expect(formatCny(0.01, 6.65)).toBe("¥0.07");
    expect(formatCny(1, 6.65)).toBe("¥6.65");
    expect(formatCny(1.234, 7)).toBe("¥8.64");
  });

  it("按四舍五入进位", () => {
    expect(formatCny(0.075, 1)).toBe("¥0.08");
    expect(formatCny(1.005, 1)).toBe("¥1.01");
    expect(formatCny(0.0749, 1)).toBe("¥0.07");
  });

  it("汇率非法时不显示", () => {
    expect(formatCny(1, 0)).toBe("");
    expect(formatCny(1, Number.NaN)).toBe("");
  });
});

describe("writeCacheFile", () => {
  it("写入失败不抛错", () => {
    // 空字符在任何平台上都是非法路径，不会真的落盘。
    expect(() => writeCacheFile("{", "\u0000/opencode-cny-cost.json")).not.toThrow();
  });
});
