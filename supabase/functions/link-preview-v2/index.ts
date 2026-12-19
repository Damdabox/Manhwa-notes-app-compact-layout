/**
 * link-preview-v2 — Supabase Edge Function (Deno)
 *
 * A copy of link-preview (which stays unchanged) with three additions:
 *   1. mangaupdates.com/series/<code>/... links are answered from the MangaUpdates API
 *      (title, cover, chapter count). If MangaUpdates answers 429 or 503 the result is
 *      fetch_failed; on any other failure it falls back to the normal page preview.
 *   2. Page titles from other sites have a trailing site name trimmed
 *      ("Tower of God | WEBTOON" -> "Tower of God"); see trimSiteName().
 *   3. redgifs.com/watch|ifr|i/<id> links get their poster image from the RedGifs API
 *      (thumbnail only), behind the REDGIFS_ENABLED switch. Never falls back to the page.
 *
 * POST { "url": string }  ->  {
 *   "thumbnailUrl": string|null, "title": string|null, "reason": string|null,
 *   "chapterCount": number|null,            // MangaUpdates only
 *   "source": "mangaupdates" | null         // "mangaupdates" when its API answered
 * }
 * reason: blocked_url | fetch_failed | timeout | not_html | no_image
 *         | daily_limit | unavailable | paused | host_unavailable | null (success)
 *   paused           - RedGifs link while REDGIFS_ENABLED is off (nothing fetched, not counted)
 *   host_unavailable - RedGifs link, but the RedGifs API failed (token, 401/403 after one
 *                      retry, 429, 5xx, other non-200, 3xx, timeout, bad JSON or shape)
 *
 * MangaUpdates:
 *   - The short code in the link is base 36 for the numeric series id
 *     ("30momdm" -> 6568447306); one GET to https://api.mangaupdates.com/v1/series/<id>
 *     (no key), with a descriptive User-Agent. 3 second limit, inside the 6 second total.
 *   - chapterCount: the first "N Chapters" in the free-text `status` field; if missing,
 *     `latest_chapter` when it is above 0 — unless `status` only lists volumes, then null.
 *   - 429 / 503: reason fetch_failed, and the mangaupdates.com page is NOT fetched (no second
 *     request to their site). A Retry-After value is logged (seconds) and otherwise ignored:
 *     the function keeps no state between requests.
 *   - The daily limit counts the request once, whether MangaUpdates or the fallback answers.
 *
 * RedGifs:
 *   - Only host redgifs.com / www.redgifs.com with path /watch/<id>, /ifr/<id> or /i/<id>
 *     (id: 3-64 letters/digits, lowercased for the API). Other redgifs.com paths get the
 *     normal page preview.
 *   - Switch: Deno.env.get("REDGIFS_ENABLED"); only "on" (trimmed, any case) enables it.
 *     When off -> 200 reason "paused", checked BEFORE the daily limit, so nothing is counted
 *     and nothing is fetched.
 *   - GET https://api.redgifs.com/v2/auth/temporary for a token (cached in memory for up to
 *     30 minutes), then GET https://api.redgifs.com/v2/gifs/<id> with that token. On 401/403
 *     the token is dropped and the whole sequence is retried once. No other retries.
 *   - Poster: gif.urls.poster, else gif.urls.thumbnail; must be https on redgifs.com or a
 *     subdomain. 404/410 or no usable poster -> no_image. Title and chapterCount are null.
 *   - Each request: DNS check, no redirects, 3 second limit inside the 6 second total,
 *     at most 256 KB of JSON read.
 *
 * Auth:
 *   - verify_jwt stays ON (platform default): the gateway rejects requests without a valid JWT/key.
 *   - Inside the function, verifyAuth({ auth: 'user' }) from @supabase/server re-verifies the
 *     caller's JWT and we additionally require role === "authenticated" (so the anon key alone
 *     is not enough). No service/secret key. Exactly one custom setting: REDGIFS_ENABLED.
 *
 * Daily limit (per user, per UTC day):
 *   - Before any page is fetched, the function calls the SQL function
 *     increment_link_preview_usage(max_per_day) AS THE CALLER: createContextClient sends the
 *     caller's own verified JWT with the platform-provided publishable key, so the database
 *     sees role "authenticated" and auth.uid() = the caller. That is the function's only
 *     database access. The SQL function is SECURITY DEFINER, reads the caller from auth.uid(),
 *     and atomically increments today's count while it is below the limit.
 *   - The count goes up BEFORE the fetch, so failed and slow lookups count too. Requests
 *     rejected earlier (unauthorized, bad_input, blocked_url by URL rules, paused) are not
 *     counted.
 *   - Over the limit -> 200 { thumbnailUrl: null, title: null, reason: "daily_limit" }.
 *   - Count could not be updated (database error / timeout) -> fail closed:
 *     200 { thumbnailUrl: null, title: null, reason: "unavailable" }, nothing is fetched.
 *
 * Limits:
 *   - Request body: max 8 KB. Input URL: max 2048 chars, https only, port 443 only,
 *     no userinfo, no IP literals, no localhost / .local / .internal / .localhost / .lan.
 *   - Every hostname (initial + each redirect target) is DNS-resolved (A + AAAA); any
 *     non-public address -> blocked_url.
 *   - Max 3 redirects, each re-validated.
 *   - 6 second total timeout (DNS + fetch + body read).
 *   - Only text/html or application/xhtml responses are read.
 *   - Body read as a stream, stopped after 512 KB or once </head> is seen.
 *   - Title cut to 200 characters; image URL must be https and at most 2048 chars.
 *   - The image itself is never fetched.
 *
 * Logging:
 *   - Logs the outcome string only (e.g. ok, blocked_url, timeout, no_image, unauthorized,
 *     daily_limit, unavailable). v2 adds ":mangaupdates" when the MangaUpdates API answered
 *     and ":mu_fallback" when it failed and the page preview was used; ":mu_backoff" for a
 *     MangaUpdates 429/503 (plus one line with the status and Retry-After seconds).
 *     RedGifs lines carry "redgifs" and only a status code or a fixed failure kind
 *     (e.g. "host_unavailable:redgifs:http_429", "paused:redgifs"); never tokens.
 *     fetch_failed may carry a short internal detail from a fixed set, e.g.
 *     "fetch_failed:http_403" or "fetch_failed:too_many_redirects". The detail is logged only,
 *     never returned to the caller. No hostnames, URLs, queries or user info are ever logged.
 */

import { createContextClient, verifyAuth } from "npm:@supabase/server@1.10.0/core";

// ---- Configuration ---------------------------------------------------------

// Origins allowed to call this function from a browser.
// "https://damdabox.github.io" is the old address and can be removed later.
const ALLOWED_ORIGINS: readonly string[] = [
  "https://getdamda.com",
  "https://damdabox.github.io",
  // REMOVE BEFORE MERGING: temporary local testing origins (python3 -m http.server 5500).
  "http://localhost:5500",
  "http://127.0.0.1:5500",
];

const MAX_URL_LENGTH = 2048;
const MAX_REQUEST_BODY_CHARS = 8 * 1024;
const MAX_REDIRECTS = 3;
const TOTAL_TIMEOUT_MS = 6000;
const MAX_HTML_BYTES = 512 * 1024;
const MAX_TITLE_LENGTH = 200;
const USER_AGENT = "LinkPreviewBot/1.0";

// MangaUpdates API (public, no key). One request per lookup.
const MANGAUPDATES_API_BASE = "https://api.mangaupdates.com/v1/series/";
const MANGAUPDATES_HOSTS: readonly string[] = ["mangaupdates.com", "www.mangaupdates.com"];
const MANGAUPDATES_TIMEOUT_MS = 3000;
const MANGAUPDATES_USER_AGENT = "DamdaLinkPreview/2.0 (+https://getdamda.com; hello@getdamda.com)";
// Series JSON includes descriptions and recommendations; anything bigger is not read.
const MAX_JSON_BYTES = 1024 * 1024;
const MAX_CHAPTER_COUNT = 100000;

// RedGifs API (temporary token, no account). Off unless REDGIFS_ENABLED is "on".
const REDGIFS_HOSTS: readonly string[] = ["redgifs.com", "www.redgifs.com"];
const REDGIFS_TOKEN_URL = "https://api.redgifs.com/v2/auth/temporary";
const REDGIFS_GIF_API_BASE = "https://api.redgifs.com/v2/gifs/";
const REDGIFS_TIMEOUT_MS = 3000;
const REDGIFS_TOKEN_MAX_AGE_MS = 30 * 60 * 1000;
const MAX_REDGIFS_JSON_BYTES = 256 * 1024;
const MAX_REDGIFS_TOKEN_LENGTH = 4096;
const REDGIFS_USER_AGENT = "DamdaLinkPreview/2.0 (+https://getdamda.com; hello@getdamda.com)";

// Lookups allowed per user per UTC day. Change this one number to change the limit.
const DAILY_LOOKUP_LIMIT = 300;
// Max time to wait for the usage count update before failing closed ("unavailable").
const USAGE_CHECK_TIMEOUT_MS = 3000;

const baseCorsHeaders: Record<string, string> = {
  // The four headers supabase.functions.invoke always sends, plus the extra ones
  // newer supabase-js versions add (per Supabase's CORS guide). Without those extras
  // the browser preflight would fail on recent SDK versions.
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info, x-retry-count, traceparent, tracestate, baggage",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};

/**
 * CORS headers for one request. Access-Control-Allow-Origin is set only when the
 * request's Origin exactly matches an entry in ALLOWED_ORIGINS; otherwise it is omitted.
 */
function corsHeadersFor(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin");
  if (origin !== null && ALLOWED_ORIGINS.includes(origin)) {
    return { ...baseCorsHeaders, "Access-Control-Allow-Origin": origin };
  }
  return { ...baseCorsHeaders };
}

// ---- Types -----------------------------------------------------------------

type Reason =
  | "blocked_url"
  | "fetch_failed"
  | "timeout"
  | "not_html"
  | "no_image"
  | "daily_limit"
  | "unavailable"
  | "paused"
  | "host_unavailable";

interface PreviewResult {
  thumbnailUrl: string | null;
  title: string | null;
  reason: Reason | null;
  chapterCount: number | null;
  source: "mangaupdates" | null;
}

/**
 * Short internal detail for log lines only. Always one of a fixed set of strings
 * (never derived from hostnames, URLs or response content), and never sent to callers.
 */
type FailureDetail =
  | "http_403"
  | "http_404"
  | "http_429"
  | "http_4xx"
  | "http_5xx"
  | "http_other"
  | "too_many_redirects"
  | "redirect_no_location";

class PreviewError extends Error {
  constructor(public reason: Reason, public detail: FailureDetail | null = null) {
    super(reason);
  }
}

function httpStatusDetail(status: number): FailureDetail {
  if (status === 403) return "http_403";
  if (status === 404) return "http_404";
  if (status === 429) return "http_429";
  if (status >= 500 && status < 600) return "http_5xx";
  if (status >= 400 && status < 500) return "http_4xx";
  return "http_other";
}

// ---- Helpers: responses & logging ------------------------------------------

function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeadersFor(req), "Content-Type": "application/json; charset=utf-8" },
  });
}

function result(
  reason: Reason | null,
  thumbnailUrl: string | null = null,
  title: string | null = null,
): PreviewResult {
  return { thumbnailUrl, title, reason, chapterCount: null, source: null };
}

/** Logs only an outcome string — never hostnames, URLs, queries or user info. */
function logOutcome(outcome: string): void {
  try {
    console.log(JSON.stringify({ fn: "link-preview-v2", outcome }));
  } catch {
    // ignore logging failures
  }
}

// ---- IP address classification ---------------------------------------------

function parseIPv4(s: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  const bytes = m.slice(1).map(Number);
  return bytes.every((b) => b >= 0 && b <= 255) ? bytes : null;
}

/** Parses an IPv6 address (optionally bracketed, optional dotted IPv4 tail) into 8 groups. */
function parseIPv6(input: string): number[] | null {
  let s = input;
  if (s.startsWith("[") && s.endsWith("]")) s = s.slice(1, -1);
  if (s.includes("%")) return null; // zone ids not accepted
  if (!s.includes(":")) return null;

  // Handle an embedded IPv4 tail (e.g. ::ffff:1.2.3.4)
  let tail: number[] = [];
  const lastColon = s.lastIndexOf(":");
  const lastPart = s.slice(lastColon + 1);
  if (lastPart.includes(".")) {
    const v4 = parseIPv4(lastPart);
    if (!v4) return null;
    tail = [(v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]];
    // Drop the IPv4 tail, keeping a trailing "::" if present ("::ffff:1.2.3.4" -> "::ffff").
    const prefix = s.slice(0, lastColon + 1);
    s = prefix.endsWith("::") ? prefix : prefix.slice(0, -1);
  }

  const doubleColon = s.split("::");
  if (doubleColon.length > 2) return null;

  const toGroups = (part: string): number[] | null => {
    if (part === "") return [];
    const out: number[] = [];
    for (const g of part.split(":")) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
      out.push(parseInt(g, 16));
    }
    return out;
  };

  const needed = 8 - tail.length;
  let groups: number[];
  if (doubleColon.length === 2) {
    const head = toGroups(doubleColon[0]);
    const rest = toGroups(doubleColon[1]);
    if (!head || !rest) return null;
    const zeros = needed - head.length - rest.length;
    if (zeros < 1) return null;
    groups = [...head, ...new Array(zeros).fill(0), ...rest];
  } else {
    const all = toGroups(s);
    if (!all || all.length !== needed) return null;
    groups = all;
  }
  groups = [...groups, ...tail];
  return groups.length === 8 ? groups : null;
}

// Non-public IPv4 ranges: [network, prefixLength]
const BLOCKED_V4: Array<[string, number]> = [
  ["0.0.0.0", 8], // "this network" / unspecified
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // TEST-NET-1
  ["192.88.99.0", 24], // 6to4 relay anycast (deprecated)
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // TEST-NET-2
  ["203.0.113.0", 24], // TEST-NET-3
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
];

function v4ToInt(b: number[]): number {
  return ((b[0] << 24) >>> 0) + (b[1] << 16) + (b[2] << 8) + b[3];
}

const BLOCKED_V4_PARSED = BLOCKED_V4.map(([net, len]) => {
  const mask = len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0;
  return { net: (v4ToInt(parseIPv4(net)!) & mask) >>> 0, mask };
});

function isBlockedIPv4(bytes: number[]): boolean {
  const ip = v4ToInt(bytes);
  return BLOCKED_V4_PARSED.some(({ net, mask }) => ((ip & mask) >>> 0) === net);
}

function isBlockedIPv6(g: number[]): boolean {
  const embeddedV4 = (): number[] => [g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff];

  // IPv4-mapped ::ffff:0:0/96 -> judge by the embedded IPv4 address
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
    return isBlockedIPv4(embeddedV4());
  }
  // NAT64 well-known prefix 64:ff9b::/96 -> judge by the embedded IPv4 address
  if (g[0] === 0x64 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    return isBlockedIPv4(embeddedV4());
  }
  // Allow only global unicast 2000::/3. This rejects ::, ::1, IPv4-compatible ::/96,
  // 64:ff9b:1::/48, 100::/64, fc00::/7 (ULA), fe80::/10 (link-local),
  // fec0::/10 (site-local), ff00::/8 (multicast), and everything else reserved.
  if ((g[0] & 0xe000) !== 0x2000) return true;
  // Reserved/special blocks inside 2000::/3
  if (g[0] === 0x2001 && g[1] < 0x0200) return true; // 2001::/23 IETF (incl. Teredo 2001::/32)
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // 2001:db8::/32 documentation
  if (g[0] === 0x2002) return true; // 2002::/16 6to4 (can embed private IPv4)
  if (g[0] === 0x3fff && g[1] < 0x1000) return true; // 3fff::/20 documentation
  return false;
}

/** True when an address string from DNS is NOT a safe public address. */
function isBlockedAddress(addr: string): boolean {
  const v4 = parseIPv4(addr);
  if (v4) return isBlockedIPv4(v4);
  const v6 = parseIPv6(addr);
  if (v6) return isBlockedIPv6(v6);
  return true; // unparseable -> block
}

function isIpLiteralHost(hostname: string): boolean {
  return (
    hostname.startsWith("[") ||
    hostname.includes(":") ||
    parseIPv4(hostname) !== null ||
    /^[0-9.]+$/.test(hostname) // any all-numeric dotted form
  );
}

// ---- URL validation (step 4) -----------------------------------------------

const BLOCKED_SUFFIXES = [".local", ".internal", ".localhost", ".lan"];

/** Returns the parsed URL if it passes all syntactic/policy checks, else null. */
function validateTargetUrl(raw: string, base?: URL): URL | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_URL_LENGTH) return null;

  let url: URL;
  try {
    url = base ? new URL(raw, base) : new URL(raw);
  } catch {
    return null;
  }
  if (url.href.length > MAX_URL_LENGTH) return null;
  if (url.protocol !== "https:") return null;
  // URL normalizes ":443" away for https, so an empty port means 443.
  if (url.port !== "" && url.port !== "443") return null;
  if (url.username !== "" || url.password !== "") return null;

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".")) return null;
  if (isIpLiteralHost(host)) return null;
  if (host === "localhost") return null;
  if (BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) return null;

  return url;
}

// ---- DNS check (step 5) ----------------------------------------------------

/**
 * Resolves A and AAAA records; throws PreviewError("blocked_url") if nothing resolves
 * or ANY address is non-public.
 *
 * NOTE: DNS rebinding between this check and the actual fetch cannot be fully ruled
 * out — fetch() performs its own resolution, and a malicious DNS server could answer
 * differently the second time. This check narrows the window but is not a guarantee.
 */
async function assertPublicHost(hostname: string, signal: AbortSignal): Promise<void> {
  const host = hostname.replace(/\.$/, "");
  const [a, aaaa] = await Promise.allSettled([
    Deno.resolveDns(host, "A", { signal }),
    Deno.resolveDns(host, "AAAA", { signal }),
  ]);
  if (signal.aborted) throw new PreviewError("timeout");

  const addresses: string[] = [];
  if (a.status === "fulfilled") addresses.push(...a.value);
  if (aaaa.status === "fulfilled") addresses.push(...aaaa.value);

  if (addresses.length === 0) throw new PreviewError("blocked_url");
  if (addresses.some(isBlockedAddress)) throw new PreviewError("blocked_url");
}

// ---- Fetching (step 6) -----------------------------------------------------

async function discardBody(res: Response): Promise<void> {
  try {
    await res.body?.cancel();
  } catch {
    // ignore
  }
}

/** Fetches with manual redirects; validates every hop. Returns the final response + URL. */
async function fetchWithChecks(
  start: URL,
  signal: AbortSignal,
): Promise<{ res: Response; finalUrl: URL }> {
  let current = start;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(current.hostname, signal);

    let res: Response;
    try {
      res = await fetch(current.href, {
        method: "GET",
        redirect: "manual",
        signal,
        credentials: "omit",
        // Only these headers are sent. The caller's Authorization / cookies are never forwarded.
        headers: {
          "Accept": "text/html,application/xhtml+xml;q=0.9",
          "Accept-Language": "en",
          "User-Agent": USER_AGENT,
        },
      });
    } catch {
      throw new PreviewError(signal.aborted ? "timeout" : "fetch_failed");
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      await discardBody(res);
      if (!location) throw new PreviewError("fetch_failed", "redirect_no_location");
      if (hop === MAX_REDIRECTS) throw new PreviewError("fetch_failed", "too_many_redirects");
      const next = validateTargetUrl(location, current);
      if (!next) throw new PreviewError("blocked_url");
      current = next;
      continue;
    }

    if (!res.ok) {
      await discardBody(res);
      throw new PreviewError("fetch_failed", httpStatusDetail(res.status));
    }
    return { res, finalUrl: current };
  }
  throw new PreviewError("fetch_failed");
}

// ---- Reading (step 7) ------------------------------------------------------

/** Reads at most MAX_HTML_BYTES, stopping early once </head> appears. */
async function readHead(res: Response, signal: AbortSignal): Promise<string> {
  const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
    await discardBody(res);
    throw new PreviewError("not_html");
  }
  if (!res.body) return "";

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let text = "";
  let bytes = 0;

  try {
    while (bytes < MAX_HTML_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = MAX_HTML_BYTES - bytes;
      const chunk = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      bytes += chunk.byteLength;
      // Search only the new text plus a small overlap for a split "</head".
      const searchFrom = Math.max(0, text.length - 6);
      text += decoder.decode(chunk, { stream: true });
      const idx = text.slice(searchFrom).search(/<\/head\s*>/i);
      if (idx !== -1) {
        text = text.slice(0, searchFrom + idx);
        break;
      }
    }
    text += decoder.decode();
  } catch {
    throw new PreviewError(signal.aborted ? "timeout" : "fetch_failed");
  } finally {
    try {
      await reader.cancel();
    } catch {
      // ignore
    }
  }
  return text;
}

// ---- Parsing (step 8) ------------------------------------------------------

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  middot: "·",
  bull: "•",
  copy: "©",
  reg: "®",
  trade: "™",
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]*);/g, (m, body: string) => {
    if (body[0] === "#") {
      const cp = body[1] === "x" || body[1] === "X"
        ? parseInt(body.slice(2), 16)
        : parseInt(body.slice(1), 10);
      if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
        return m;
      }
      return String.fromCodePoint(cp);
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? m;
  });
}

/** Parses tag attributes, tolerant of order and of single, double or no quotes. */
function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const inner = tag.replace(/^<\s*[a-zA-Z]+/, "").replace(/\/?\s*>$/, "");
  const re = /([^\s"'=<>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(inner)) !== null) {
    const name = m[1].toLowerCase();
    if (name in attrs) continue; // first occurrence wins
    attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

/** Lowercases ASCII A-Z only, so every index lines up with the original string. */
function asciiLower(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out += c >= 65 && c <= 90 ? String.fromCharCode(c + 32) : s[i];
  }
  return out;
}

/** True for [A-Za-z0-9_] (a regex \w character). NaN (past the end) is false. */
function isWordCharCode(c: number): boolean {
  return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
}

interface StripMarker {
  open: string; // lowercase opening marker
  close: string; // lowercase closing marker
  isTag: boolean; // tag markers need a word boundary after `open` and allow "\s*>" after `close`
  next: number; // cached index of the next opening at/after the scan position; -1 = none left
}

/** Index of the next real opening marker at or after `from`, or -1. */
function findOpening(lower: string, m: StripMarker, from: number): number {
  for (;;) {
    const i = lower.indexOf(m.open, from);
    if (i === -1) return -1;
    if (!m.isTag || !isWordCharCode(lower.charCodeAt(i + m.open.length))) return i;
    // "<scripts" etc.: not an opening. The marker has only one "<", so resume after it.
    from = i + m.open.length;
  }
}

/** Index just past the closing marker found at or after `from`, or -1. */
function findClosingEnd(lower: string, m: StripMarker, from: number): number {
  for (;;) {
    const i = lower.indexOf(m.close, from);
    if (i === -1) return -1;
    let j = i + m.close.length;
    if (!m.isTag) return j;
    // Skip "\s*" (String.prototype.trim uses the same whitespace set as \s).
    while (j < lower.length && lower[j].trim() === "") j++;
    if (lower[j] === ">") return j + 1;
    // Text in (i, j) is the marker tail plus whitespace and holds no "<", so resume at j.
    from = j;
  }
}

/**
 * Removes HTML comments and <script>/<style> blocks in one forward pass.
 * Each marker's searches only ever move forward, so no text is scanned twice per marker.
 * An opening marker with no closing marker drops everything from it to the end.
 */
function stripIgnoredBlocks(html: string): string {
  const lower = asciiLower(html);
  const markers: StripMarker[] = [
    { open: "<!--", close: "-->", isTag: false, next: -2 },
    { open: "<script", close: "</script", isTag: true, next: -2 },
    { open: "<style", close: "</style", isTag: true, next: -2 },
  ];
  const parts: string[] = [];
  let pos = 0;

  while (pos < html.length) {
    let best: StripMarker | null = null;
    for (const m of markers) {
      // Re-search only when the cached hit is behind the scan position (-2 = not searched yet).
      if (m.next !== -1 && m.next < pos) m.next = findOpening(lower, m, pos);
      if (m.next !== -1 && (best === null || m.next < best.next)) best = m;
    }
    if (best === null) break;

    parts.push(html.slice(pos, best.next));
    const end = findClosingEnd(lower, best, best.next + best.open.length);
    if (end === -1) {
      pos = html.length; // unclosed: drop the rest of the document
      break;
    }
    pos = end;
  }
  if (pos < html.length) parts.push(html.slice(pos));
  return parts.join("");
}

/** Lowercase letters and digits only, for loose site-name comparisons. */
function looseKey(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** "www.webtoons.com" -> "webtoons" (the label before the last dot). */
function hostLabel(hostname: string): string {
  const labels = hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "").split(".");
  return labels.length >= 2 ? looseKey(labels[labels.length - 2]) : "";
}

const TITLE_SEPARATORS = [" | ", " - ", " – ", " — "];

/**
 * Removes a trailing site name from a page title, using only generic rules (no per-site lists):
 * the part after the LAST " | ", " - ", " – " or " — " is dropped when it contains og:site_name,
 * or matches the page's host name (letters/digits only, either one containing the other).
 * Runs at most twice ("Berserk | Manga - MyAnimeList.net" -> "Berserk | Manga" stays, since
 * "Manga" matches neither). Never returns an empty title: falls back to the original.
 * A subtitle like "Re:Zero - Starting Life in Another World" is kept, since it matches neither.
 */
function trimSiteName(title: string, siteName: string | null, pageUrl: URL): string {
  const site = looseKey(siteName ?? "");
  const host = hostLabel(pageUrl.hostname);
  if (site.length < 3 && host.length < 3) return title;
  const matches = (segment: string): boolean => {
    const key = looseKey(segment);
    if (key.length < 3) return false;
    // og:site_name: the tail must contain it ("MyAnimeList.net" / "MyAnimeList.net").
    // Not the other way round: some sites put the series name in og:site_name.
    if (site.length >= 3 && key.includes(site)) return true;
    // Host: either way ("WEBTOON" vs webtoons.com, "Tapas Web Community" vs tapas.io).
    return host.length >= 3 && (key.includes(host) || host.includes(key));
  };

  let current = title;
  for (let pass = 0; pass < 2; pass++) {
    let cut = -1;
    let sepLength = 0;
    for (const sep of TITLE_SEPARATORS) {
      const i = current.lastIndexOf(sep);
      if (i > cut) {
        cut = i;
        sepLength = sep.length;
      }
    }
    if (cut <= 0) break;
    const head = current.slice(0, cut).trim();
    const tail = current.slice(cut + sepLength).trim();
    if (!head || !matches(tail)) break;
    current = head;
  }
  return current || title;
}

function parseHead(
  html: string,
  pageUrl: URL,
): { images: string[]; title: string | null } {
  // Remove comments and script/style contents so they can't produce false matches.
  const head = stripIgnoredBlocks(html);

  const meta = new Map<string, string>();
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = parseAttributes(m[0]);
    const key = (a["property"] ?? a["name"] ?? "").trim().toLowerCase();
    const content = (a["content"] ?? "").trim();
    if (key && content && !meta.has(key)) meta.set(key, content);
  }

  let linkImage: string | null = null;
  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    const a = parseAttributes(m[0]);
    const rels = (a["rel"] ?? "").toLowerCase().split(/\s+/);
    const href = (a["href"] ?? "").trim();
    if (rels.includes("image_src") && href) {
      linkImage = href;
      break;
    }
  }

  const images = [
    meta.get("og:image:secure_url"),
    meta.get("og:image"),
    meta.get("twitter:image"),
    meta.get("twitter:image:src"),
    linkImage ?? undefined,
  ].filter((v): v is string => typeof v === "string" && v.length > 0);

  let rawTitle = meta.get("og:title") ?? null;
  if (!rawTitle) {
    const t = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(head);
    rawTitle = t ? decodeEntities(t[1]) : null;
  }
  let title: string | null = null;
  if (rawTitle) {
    const siteName = (meta.get("og:site_name") ?? "").replace(/\s+/g, " ").trim() || null;
    const cleaned = trimSiteName(rawTitle.replace(/\s+/g, " ").trim(), siteName, pageUrl);
    const chars = Array.from(cleaned);
    title = (chars.length > MAX_TITLE_LENGTH ? chars.slice(0, MAX_TITLE_LENGTH).join("") : cleaned)
      .trim() || null;
  }

  return { images, title };
}

/** Resolves and validates an image candidate. Returns a safe https URL string or null. */
function normalizeImageUrl(candidate: string, pageUrl: URL): string | null {
  if (candidate.length > MAX_URL_LENGTH) return null;
  let url: URL;
  try {
    url = new URL(candidate, pageUrl);
  } catch {
    return null;
  }
  if (url.protocol === "http:") url.protocol = "https:";
  if (url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "") return null;

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  // Same host rules as validateTargetUrl.
  if (!host.includes(".")) return null;
  if (isIpLiteralHost(host)) return null;
  if (host === "localhost") return null;
  if (BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) return null;

  const href = url.href;
  return href.length <= MAX_URL_LENGTH ? href : null;
}

// ---- Daily limit ------------------------------------------------------------

/**
 * Counts one lookup for the caller, as the caller (their JWT + the publishable key; no
 * secret key). Returns "ok" when the lookup may go ahead, "daily_limit" when today's limit
 * is already used up, and "unavailable" on any error or timeout (fail closed). Never throws.
 */
async function claimDailyLookup(token: string): Promise<"ok" | "daily_limit" | "unavailable"> {
  try {
    const supabase = createContextClient({ auth: { token } });
    const { data, error } = await supabase
      .rpc("increment_link_preview_usage", { max_per_day: DAILY_LOOKUP_LIMIT })
      .abortSignal(AbortSignal.timeout(USAGE_CHECK_TIMEOUT_MS));
    if (error || typeof data !== "boolean") return "unavailable";
    return data ? "ok" : "daily_limit";
  } catch {
    return "unavailable";
  }
}

// ---- MangaUpdates ----------------------------------------------------------

/**
 * Numeric series id for a mangaupdates.com/series/<code>[/...] link, or null.
 * The code is the id in base 36. At most 10 characters, so the number stays an exact
 * integer (36^10 < 2^53).
 */
function mangaUpdatesSeriesId(target: URL): number | null {
  const host = target.hostname.toLowerCase().replace(/\.$/, "");
  if (!MANGAUPDATES_HOSTS.includes(host)) return null;
  const m = /^\/series\/([0-9a-z]{1,10})(?:\/|$)/i.exec(target.pathname);
  if (!m) return null;
  const id = parseInt(m[1], 36);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Reads a JSON body of at most maxBytes. Throws on anything else. */
async function readJson(res: Response, maxBytes = MAX_JSON_BYTES): Promise<unknown> {
  const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("json") || !res.body) throw new Error("not_json");
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error("too_large");
      chunks.push(value);
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // ignore
    }
  }
  const all = new Uint8Array(bytes);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: false }).decode(all));
}

/**
 * Chapter count from a MangaUpdates series record:
 *   1. the first "N Chapters" in `status` ("652 Chapters (Ongoing) ..." -> 652),
 *   2. else, if `status` lists volumes only, null,
 *   3. else `latest_chapter` when it is a whole number above 0,
 *   4. else null.
 */
function mangaUpdatesChapterCount(status: unknown, latestChapter: unknown): number | null {
  const text = typeof status === "string" ? status : "";
  const m = /(\d[\d,]*)\s+chapters?\b/i.exec(text);
  if (m) {
    const n = parseInt(m[1].replace(/,/g, ""), 10);
    return n > 0 && n <= MAX_CHAPTER_COUNT ? n : null;
  }
  if (/\bvol(?:ume)?s?\b/i.test(text)) return null;
  if (typeof latestChapter === "number" && Number.isInteger(latestChapter) &&
      latestChapter > 0 && latestChapter <= MAX_CHAPTER_COUNT) {
    return latestChapter;
  }
  return null;
}

/**
 * Retry-After as whole seconds from now (it may be seconds or an HTTP date), or null.
 * Used for logging only.
 */
function retryAfterSeconds(value: string | null): number | null {
  if (value === null) return null;
  const v = value.trim();
  if (/^\d{1,10}$/.test(v)) return parseInt(v, 10);
  const when = Date.parse(v);
  return Number.isFinite(when) ? Math.max(0, Math.ceil((when - Date.now()) / 1000)) : null;
}

/**
 * One request to the MangaUpdates API, limited to MANGAUPDATES_TIMEOUT_MS and to the
 * overall signal. Returns a result with source "mangaupdates"; for a 429 or 503 a
 * fetch_failed result with source null (no page fallback, so their site isn't asked
 * twice); or null on any other failure (the caller then falls back to the normal page
 * preview). Never throws.
 */
async function buildMangaUpdatesPreview(
  seriesId: number,
  signal: AbortSignal,
): Promise<PreviewResult | null> {
  const apiUrl = new URL(MANGAUPDATES_API_BASE + seriesId);
  try {
    const muSignal = AbortSignal.any([signal, AbortSignal.timeout(MANGAUPDATES_TIMEOUT_MS)]);
    // Same DNS check as every other fetch, even though the host is fixed.
    await assertPublicHost(apiUrl.hostname, muSignal);
    const res = await fetch(apiUrl.href, {
      method: "GET",
      redirect: "manual",
      signal: muSignal,
      credentials: "omit",
      headers: {
        "Accept": "application/json",
        "User-Agent": MANGAUPDATES_USER_AGENT,
      },
    });
    if (res.status === 429 || res.status === 503) {
      const retryAfter = retryAfterSeconds(res.headers.get("retry-after"));
      await discardBody(res);
      try {
        console.log(JSON.stringify({
          fn: "link-preview-v2",
          outcome: "mu_backoff",
          status: res.status,
          retry_after_s: retryAfter,
        }));
      } catch {
        // ignore logging failures
      }
      return result("fetch_failed");
    }
    if (res.status !== 200) {
      await discardBody(res);
      return null;
    }
    const data = await readJson(res) as {
      title?: unknown;
      image?: { url?: { original?: unknown; thumb?: unknown } };
      status?: unknown;
      latest_chapter?: unknown;
    } | null;
    if (!data || typeof data !== "object") return null;

    let title: string | null = null;
    if (typeof data.title === "string") {
      const cleaned = decodeEntities(data.title).replace(/\s+/g, " ").trim();
      const chars = Array.from(cleaned);
      title = (chars.length > MAX_TITLE_LENGTH ? chars.slice(0, MAX_TITLE_LENGTH).join("") : cleaned)
        .trim() || null;
    }
    if (!title) return null;

    let thumbnailUrl: string | null = null;
    for (const candidate of [data.image?.url?.original, data.image?.url?.thumb]) {
      if (typeof candidate === "string" && candidate) {
        thumbnailUrl = normalizeImageUrl(candidate, apiUrl);
        if (thumbnailUrl) break;
      }
    }

    return {
      thumbnailUrl,
      title,
      reason: thumbnailUrl ? null : "no_image",
      chapterCount: mangaUpdatesChapterCount(data.status, data.latest_chapter),
      source: "mangaupdates",
    };
  } catch {
    return null;
  }
}

// ---- RedGifs ---------------------------------------------------------------

/** True only when REDGIFS_ENABLED is "on" (trimmed, any case). Unset or anything else: off. */
function redgifsEnabled(): boolean {
  try {
    return (Deno.env.get("REDGIFS_ENABLED") ?? "").trim().toLowerCase() === "on";
  } catch {
    return false;
  }
}

/**
 * Lowercased gif id for a redgifs.com/watch|ifr|i/<id> link (one optional trailing
 * slash allowed), or null. Any other redgifs.com path is not handled here.
 */
function redgifsGifId(target: URL): string | null {
  const host = target.hostname.toLowerCase().replace(/\.$/, "");
  if (!REDGIFS_HOSTS.includes(host)) return null;
  const m = /^\/(?:watch|ifr|i)\/([A-Za-z0-9]{3,64})\/?$/.exec(target.pathname);
  return m ? m[1].toLowerCase() : null;
}

/** Module-level token cache; one per running function instance. */
let redgifsTokenCache: { token: string; fetchedAt: number } | null = null;

/** A RedGifs failure. `kind` is from a fixed set or "http_<status>"; logged only. */
class RedgifsFailure extends Error {
  constructor(public kind: string) {
    super(kind);
  }
}

/**
 * One GET to the RedGifs API: DNS check, no redirects, REDGIFS_TIMEOUT_MS inside the
 * overall signal. Returns the status, and the parsed JSON body for a 200 (else null).
 * Throws on network errors, timeouts, non-JSON or oversized bodies.
 */
async function redgifsGet(
  url: string,
  token: string | null,
  signal: AbortSignal,
): Promise<{ status: number; body: unknown }> {
  const reqSignal = AbortSignal.any([signal, AbortSignal.timeout(REDGIFS_TIMEOUT_MS)]);
  await assertPublicHost(new URL(url).hostname, reqSignal);
  const headers: Record<string, string> = {
    "Accept": "application/json",
    "User-Agent": REDGIFS_USER_AGENT,
  };
  if (token !== null) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(url, {
    method: "GET",
    redirect: "manual",
    signal: reqSignal,
    credentials: "omit",
    headers,
  });
  if (res.status !== 200) {
    await discardBody(res);
    return { status: res.status, body: null };
  }
  return { status: 200, body: await readJson(res, MAX_REDGIFS_JSON_BYTES) };
}

/** A cached token younger than 30 minutes, or a new temporary one. Throws RedgifsFailure. */
async function getRedgifsToken(signal: AbortSignal): Promise<string> {
  const cached = redgifsTokenCache;
  if (cached && Date.now() - cached.fetchedAt < REDGIFS_TOKEN_MAX_AGE_MS) return cached.token;
  redgifsTokenCache = null;

  const { status, body } = await redgifsGet(REDGIFS_TOKEN_URL, null, signal);
  if (status !== 200) throw new RedgifsFailure(`token_http_${status}`);
  const token = body && typeof body === "object" ? (body as { token?: unknown }).token : undefined;
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_REDGIFS_TOKEN_LENGTH) {
    throw new RedgifsFailure("token_bad_shape");
  }
  redgifsTokenCache = { token, fetchedAt: Date.now() };
  return token;
}

/** https on redgifs.com or a subdomain, and passes normalizeImageUrl; else null. */
function redgifsImageUrl(candidate: unknown): string | null {
  if (typeof candidate !== "string" || candidate.length === 0) return null;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host !== "redgifs.com" && !host.endsWith(".redgifs.com")) return null;
  return normalizeImageUrl(candidate, url);
}

/**
 * Poster from a gif response: { gif: { urls: { poster, thumbnail } } } or the gif object
 * itself at the top level. Throws RedgifsFailure("bad_shape") when no gif object can be
 * found at all; returns null when the gif has no usable poster or thumbnail.
 */
function redgifsPosterFromBody(body: unknown): string | null {
  const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);
  if (!isObject(body)) throw new RedgifsFailure("bad_shape");
  let gif: Record<string, unknown>;
  if (isObject(body.gif)) gif = body.gif;
  else if ("urls" in body || "id" in body) gif = body;
  else throw new RedgifsFailure("bad_shape");

  const urls = gif.urls;
  if (!isObject(urls)) return null;
  return redgifsImageUrl(urls.poster) ?? redgifsImageUrl(urls.thumbnail);
}

/** Token + gif lookup once. Returns the gif response status and body. */
async function redgifsLookupOnce(
  gifId: string,
  signal: AbortSignal,
): Promise<{ status: number; body: unknown }> {
  const token = await getRedgifsToken(signal);
  return await redgifsGet(REDGIFS_GIF_API_BASE + encodeURIComponent(gifId), token, signal);
}

/**
 * Poster image for one RedGifs gif. Never falls back to the page preview and never
 * throws. On 401/403 the cached token is dropped and the sequence is retried once.
 */
async function buildRedgifsPreview(
  gifId: string,
  signal: AbortSignal,
): Promise<{ preview: PreviewResult; detail: string }> {
  const unavailable = (kind: string) => ({
    preview: result("host_unavailable"),
    detail: `redgifs:${kind}`,
  });
  try {
    let gif = await redgifsLookupOnce(gifId, signal);
    if (gif.status === 401 || gif.status === 403) {
      redgifsTokenCache = null;
      gif = await redgifsLookupOnce(gifId, signal); // the one retry
      if (gif.status === 401 || gif.status === 403) {
        redgifsTokenCache = null;
        return unavailable(`http_${gif.status}_after_retry`);
      }
    }
    if (gif.status === 404 || gif.status === 410) {
      return { preview: result("no_image"), detail: `redgifs:http_${gif.status}` };
    }
    if (gif.status !== 200) return unavailable(`http_${gif.status}`);

    const poster = redgifsPosterFromBody(gif.body);
    if (!poster) return { preview: result("no_image"), detail: "redgifs:no_poster" };
    return { preview: result(null, poster, null), detail: "redgifs:http_200" };
  } catch (err) {
    if (err instanceof RedgifsFailure) return unavailable(err.kind);
    if (err instanceof PreviewError) {
      // From assertPublicHost: timeout, or a non-public / unresolvable address.
      return unavailable(err.reason === "timeout" ? "timeout" : "dns");
    }
    if (err instanceof SyntaxError) return unavailable("bad_json");
    if (err instanceof Error && (err.message === "not_json" || err.message === "too_large")) {
      return unavailable(err.message);
    }
    const name = err instanceof Error ? err.name : "";
    if (signal.aborted || name === "TimeoutError" || name === "AbortError") {
      return unavailable("timeout");
    }
    return unavailable("network");
  }
}

// ---- Main flow -------------------------------------------------------------

/**
 * `detail` is for logging only; callers receive `preview` alone. One 6 second budget
 * covers the MangaUpdates attempt (at most 3 of it) and the page preview fallback.
 */
async function buildPreview(
  target: URL,
): Promise<{ preview: PreviewResult; detail: string | null }> {
  const signal = AbortSignal.timeout(TOTAL_TIMEOUT_MS);

  // RedGifs: API only, never the page preview. The switch was checked in handler().
  const gifId = redgifsGifId(target);
  if (gifId !== null) return await buildRedgifsPreview(gifId, signal);

  const seriesId = mangaUpdatesSeriesId(target);
  let fellBack = false;
  if (seriesId !== null) {
    const mu = await buildMangaUpdatesPreview(seriesId, signal);
    if (mu) return { preview: mu, detail: mu.source === "mangaupdates" ? "mangaupdates" : "mu_backoff" };
    fellBack = true;
  }

  const page = await buildPagePreview(target, signal);
  const detail = page.detail ?? (fellBack ? "mu_fallback" : null);
  return { preview: page.preview, detail };
}

async function buildPagePreview(
  target: URL,
  signal: AbortSignal,
): Promise<{ preview: PreviewResult; detail: FailureDetail | null }> {
  try {
    const { res, finalUrl } = await fetchWithChecks(target, signal);
    const html = await readHead(res, signal);
    const { images, title } = parseHead(html, finalUrl);

    for (const candidate of images) {
      const thumb = normalizeImageUrl(candidate, finalUrl);
      if (thumb) return { preview: result(null, thumb, title), detail: null };
    }
    return { preview: result("no_image", null, title), detail: null };
  } catch (err) {
    if (err instanceof PreviewError) return { preview: result(err.reason), detail: err.detail };
    return { preview: result(signal.aborted ? "timeout" : "fetch_failed"), detail: null };
  }
}

async function handler(req: Request): Promise<Response> {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeadersFor(req) });
  }
  if (req.method !== "POST") {
    return json(req, { error: "method_not_allowed" }, 405);
  }

  // Auth: verify_jwt is ON at the gateway; re-verify here and require a signed-in user.
  // The verified token is kept only to count this lookup as the caller (see claimDailyLookup).
  let token: string;
  try {
    const { data: auth, error } = await verifyAuth(req, { auth: "user" });
    if (
      error || !auth?.userClaims?.id || auth.userClaims.role !== "authenticated" ||
      typeof auth.token !== "string" || auth.token.length === 0
    ) {
      logOutcome("unauthorized");
      return json(req, { error: "unauthorized" }, 401);
    }
    token = auth.token;
  } catch {
    logOutcome("auth_error");
    return json(req, { error: "unauthorized" }, 401);
  }

  // Parse input
  let rawUrl: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_REQUEST_BODY_CHARS) throw new Error("too large");
    rawUrl = (JSON.parse(text) as { url?: unknown })?.url;
  } catch {
    logOutcome("bad_input");
    return json(req, result("blocked_url"), 400);
  }
  if (typeof rawUrl !== "string") {
    logOutcome("bad_input");
    return json(req, result("blocked_url"), 400);
  }

  const target = validateTargetUrl(rawUrl.trim());
  if (!target) {
    logOutcome("blocked_url");
    return json(req, result("blocked_url"), 400);
  }

  // RedGifs switch: checked BEFORE the daily limit, so a paused lookup fetches nothing
  // and doesn't use up the user's daily lookups.
  if (redgifsGifId(target) !== null && !redgifsEnabled()) {
    logOutcome("paused:redgifs");
    return json(req, result("paused"), 200);
  }

  // Daily limit: count this lookup BEFORE fetching anything. Over the limit or no count
  // possible -> stop here; nothing is fetched.
  const usage = await claimDailyLookup(token);
  if (usage !== "ok") {
    logOutcome(usage);
    return json(req, result(usage), 200);
  }

  const { preview, detail } = await buildPreview(target);
  const outcome = preview.reason ?? "ok";
  logOutcome(detail ? `${outcome}:${detail}` : outcome);
  return json(req, preview, 200);
}

export default {
  fetch: async (req: Request): Promise<Response> => {
    try {
      return await handler(req);
    } catch {
      // Last-resort guard: never let an error escape unhandled.
      logOutcome("internal_error");
      return json(req, result("fetch_failed"), 200);
    }
  },
};
