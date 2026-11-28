/**
 * 汇率与金额的纯逻辑：拉取、解析、缓存读写、回退链、人民币格式化。
 *
 * 所有会碰磁盘或网络的入口都接收依赖，测试可注入假实现，不读写真实文件。
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/** 汇率接口：Frankfurter，USD → CNY。 */
export const RATE_URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY";

/** 汇率请求超时（毫秒）。 */
export const RATE_TIMEOUT_MS = 2000;

/** 缓存缺失或非法时的兜底汇率；按实测现价初始化，非猜测。 */
export const FALLBACK_CNY_PER_USD = 6.65;

/** 缓存文件名；目录由 `cacheFilePath` 决定。 */
export const CACHE_FILE_NAME = "opencode-cny-cost.json";

/** 汇率缓存内容。 */
export type RateCache = {
  cnyPerUsd: number;
  fetchedAt: string;
};

/** 只需要 `ok` / `status` / `json` 的最小 fetch 形状，便于注入。 */
export type FetchLike = (
  input: string,
  init?: { signal?: AbortSignal },
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

/** 拉取与缓存的可注入依赖。 */
export type RateDependencies = {
  fetchImpl?: FetchLike;
  readCache?: () => string | undefined;
  writeCache?: (raw: string) => void;
  timeoutMs?: number;
  now?: () => Date;
};

/** 汇率必须是有限正数，其余（字符串、0、负数、NaN、Infinity）都视为非法。 */
export function isValidRate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** 从接口响应体里只取 `rates.CNY`；结构异常返回 undefined，按拉取失败处理。 */
export function parseRateResponse(body: unknown): number | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const rates = (body as { rates?: unknown }).rates;
  if (typeof rates !== "object" || rates === null) return undefined;
  const cny = (rates as { CNY?: unknown }).CNY;
  return isValidRate(cny) ? cny : undefined;
}

/** 解析缓存文本；JSON 损坏、字段缺失或汇率非法都返回 undefined。 */
export function parseCache(raw: string | null | undefined): RateCache | undefined {
  if (typeof raw !== "string" || raw.trim().length === 0) return undefined;

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return undefined;
  }

  if (typeof body !== "object" || body === null) return undefined;
  const entry = body as { cnyPerUsd?: unknown; fetchedAt?: unknown };
  if (!isValidRate(entry.cnyPerUsd)) return undefined;

  return {
    cnyPerUsd: entry.cnyPerUsd,
    fetchedAt: typeof entry.fetchedAt === "string" ? entry.fetchedAt : "",
  };
}

/** 生成缓存文本；字段固定为 `{ cnyPerUsd, fetchedAt }`。 */
export function serializeCache(cnyPerUsd: number, fetchedAt: string): string {
  return JSON.stringify({ cnyPerUsd, fetchedAt });
}

/** 缓存路径固定为 `~/.local/share/opencode/opencode-cny-cost.json`。 */
export function cacheFilePath(home: string = homedir()): string {
  return path.join(home, ".local", "share", "opencode", CACHE_FILE_NAME);
}

/** 读缓存文件；不存在或不可读都返回 undefined，不抛错。 */
export function readCacheFile(file: string = cacheFilePath()): string | undefined {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

/** 写缓存文件；目录不可建或文件不可写时静默降级，不影响 UI。 */
export function writeCacheFile(raw: string, file: string = cacheFilePath()): void {
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, raw, "utf8");
  } catch {
    // 缓存只是加速与离线兜底，写失败不应影响调用方。
  }
}

/** 从缓存文本取汇率；读盘或解析失败返回 undefined。 */
export function readCachedCnyPerUsd(
  read: () => string | undefined = readCacheFile,
): number | undefined {
  try {
    return parseCache(read())?.cnyPerUsd;
  } catch {
    return undefined;
  }
}

/**
 * 请求一次汇率。非 2xx、响应结构异常、超时或 fetch 抛错都转为 reject，
 * 由 `loadCnyPerUsd` 统一走缓存回退。
 */
export async function fetchCnyPerUsd(
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs: number = RATE_TIMEOUT_MS,
): Promise<number> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("汇率请求超时"));
    }, timeoutMs);
  });

  const request = (async () => {
    const response = await fetchImpl(RATE_URL, { signal: controller.signal });
    if (!response.ok) throw new Error(`汇率接口返回 ${response.status}`);
    const rate = parseRateResponse(await response.json());
    if (rate === undefined) throw new Error("汇率响应缺少有效的 CNY 字段");
    return rate;
  })();

  try {
    return await Promise.race([request, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * 回退链：拉取成功用新值并尽力写缓存；拉取失败读缓存；缓存缺失或非法用 6.65。
 * 不会 reject，保证 TUI 永远拿到一个可用汇率。
 */
export async function loadCnyPerUsd(deps: RateDependencies = {}): Promise<number> {
  try {
    const rate = await fetchCnyPerUsd(deps.fetchImpl, deps.timeoutMs);
    const fetchedAt = (deps.now?.() ?? new Date()).toISOString();
    try {
      (deps.writeCache ?? writeCacheFile)(serializeCache(rate, fetchedAt));
    } catch {
      // 写缓存失败只影响下次离线兜底，本次仍用刚拉到的汇率。
    }
    return rate;
  } catch {
    return readCachedCnyPerUsd(deps.readCache) ?? FALLBACK_CNY_PER_USD;
  }
}

/** 金额四舍五入到分；用十进制移位避免 `0.075` 这类二进制边界少进一位。 */
function roundToCents(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return value;
  const shifted = Number(`${value}e2`);
  if (!Number.isFinite(shifted)) return Math.round(value * 100) / 100;
  return Number(`${Math.round(shifted)}e-2`);
}

/**
 * 会话累计 USD 成本 → 展示文本。
 * 成本为 0（或非正、非有限）返回空串；0 < 金额 < 0.01 返回 `¥<0.01`；
 * 其余保留两位小数，形如 `¥0.07`。
 */
export function formatCny(usdCost: number, cnyPerUsd: number): string {
  if (!Number.isFinite(usdCost) || usdCost <= 0) return "";
  if (!isValidRate(cnyPerUsd)) return "";

  const cny = usdCost * cnyPerUsd;
  if (!Number.isFinite(cny) || cny <= 0) return "";
  if (cny < 0.01) return "¥<0.01";

  return `¥${roundToCents(cny).toFixed(2)}`;
}
