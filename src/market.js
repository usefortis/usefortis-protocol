// Live market layer. Follows REG.marketSource only; the CA record never gates it.
import { REG, resolveCA } from "./register.js";

const POLL_MS = 60000;
const RETRY_BASE = 2000;
const RETRY_CAP = 30000;
const RETRIES = 4;
const TIMEOUT = 10000;

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- formatting ----------
export function fmtUsd(n) {
  if (!Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: a >= 1000 ? 0 : 2, minimumFractionDigits: a >= 1000 ? 0 : 2 });
  if (a === 0) return "$0";
  // small prices: keep 4 significant digits
  const d = Math.min(12, Math.max(4, 3 - Math.floor(Math.log10(a))));
  return "$" + n.toFixed(d);
}
export function fmtCompact(n) {
  if (!Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  const u = [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]].find(([v]) => a >= v);
  if (u) return "$" + (n / u[0]).toFixed(2) + u[1];
  return "$" + n.toFixed(2);
}
export function fmtPct(n) {
  if (!Number.isFinite(n)) return "—";
  return (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(2) + "%";
}
export const dirOf = (n) => (n >= 0 ? "up" : "down");

// ---------- fetching ----------
async function getJSON(url, signal) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT);
  const onAbort = () => ctl.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { accept: "application/json" } });
    if (!r.ok) throw new Error("http " + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
    signal?.removeEventListener("abort", onAbort);
  }
}

async function withBackoff(fn, signal) {
  let delay = RETRY_BASE;
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (signal?.aborted || i >= RETRIES) throw e;
      await new Promise((res) => setTimeout(res, delay));
      delay = Math.min(delay * 2, RETRY_CAP);
    }
  }
}

const num = (v) => {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return Number.isFinite(n) ? n : NaN;
};

function parseTrending(j) {
  const inc = new Map();
  (j.included || []).forEach((i) => i.type === "token" && inc.set(i.id, i));
  const out = [];
  for (const p of j.data || []) {
    const a = p.attributes || {};
    const tid = p.relationships?.base_token?.data?.id;
    const t = inc.get(tid)?.attributes;
    if (!t || !t.address) continue;
    const logo = t.image_url && !/missing/i.test(t.image_url) ? t.image_url : "";
    out.push({
      key: t.address.toLowerCase(),
      address: t.address,
      symbol: t.symbol || (a.name || "?").split("/")[0].trim(),
      name: t.name || a.name || "",
      logo,
      price: num(a.base_token_price_usd),
      change: num(a.price_change_percentage?.h24),
      volume: num(a.volume_usd?.h24),
      liquidity: num(a.reserve_in_usd),
    });
  }
  return out;
}

function parseOwn(j, address) {
  const pairs = Array.isArray(j) ? j : j?.pairs;
  const p = pairs && pairs[0];
  if (!p) throw new Error("no pair");
  return {
    key: address.toLowerCase(),
    address,
    symbol: p.baseToken?.symbol || REG.project.name.toUpperCase(),
    name: p.baseToken?.name || REG.project.name,
    price: num(p.priceUsd),
    change: num(p.priceChange?.h24),
    volume: num(p.volume?.h24),
    liquidity: num(p.liquidity?.usd),
  };
}

// ---------- state & controller ----------
const state = {
  trending: null, // last good list (all parsed)
  own: null, // last good own-token data
  trendingErr: false,
  ownErr: false,
  sort: "volume",
};
const subs = new Set();
export const onMarket = (fn) => (subs.add(fn), () => subs.delete(fn));
const emit = () => subs.forEach((f) => f(view()));

const sorters = {
  volume: (a, b) => b.volume - a.volume,
  gainers: (a, b) => b.change - a.change,
  liquidity: (a, b) => b.liquidity - a.liquidity,
};

// View: row #1 own + exactly 9 trending (own token deduped out of trending).
export function view() {
  const ca = resolveCA();
  const ownKey = ca.branch === "stated" ? ca.address.toLowerCase() : null;
  let list = null;
  if (state.trending) {
    const seen = new Set();
    list = state.trending
      .filter((r) => {
        if (ownKey && r.key === ownKey) return false;
        if (seen.has(r.key)) return false;
        seen.add(r.key);
        return true;
      })
      .sort(sorters.volume) // membership: top 9 by 24h volume
      .slice(0, 9)
      .sort(sorters[state.sort] || sorters.volume);
  }
  return {
    ca,
    own: state.own,
    ownErr: state.ownErr,
    trending: list,
    trendingErr: state.trendingErr,
    sort: state.sort,
  };
}
export function setSort(s) {
  state.sort = s;
  emit();
}

let ctl = null;
let timer = null;
let running = false;

async function refresh() {
  ctl?.abort();
  ctl = new AbortController();
  const signal = ctl.signal;
  const ca = resolveCA();
  const jobs = [
    withBackoff(() => getJSON(REG.marketSource.trending, signal), signal)
      .then((j) => {
        const rows = parseTrending(j);
        if (!rows.length) throw new Error("empty");
        state.trending = rows;
        state.trendingErr = false;
      })
      .catch(() => {
        if (!signal.aborted) state.trendingErr = true;
      }),
  ];
  if (ca.branch === "stated") {
    jobs.push(
      withBackoff(() => getJSON(REG.marketSource.ownPairs + ca.address, signal), signal)
        .then((j) => {
          state.own = parseOwn(j, ca.address);
          state.ownErr = false;
        })
        .catch(() => {
          if (!signal.aborted) state.ownErr = true;
        })
    );
  }
  await Promise.all(jobs);
  if (!signal.aborted) emit();
}

function schedule() {
  clearTimeout(timer);
  if (document.hidden || !running) return;
  timer = setTimeout(async () => {
    await refresh();
    schedule();
  }, POLL_MS);
}

export function startMarket() {
  running = true;
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) {
      clearTimeout(timer);
      ctl?.abort(); // pause while hidden
    } else {
      await refresh(); // fetch immediately on visible
      schedule();
    }
  });
  if (!document.hidden) refresh().then(schedule);
}

// ---------- number animation ----------
const ease = (t) => 1 - Math.pow(1 - t, 3);
export function animateNumber(el, to, fmt, { from = 0, ms = 900 } = {}) {
  cancelAnimationFrame(el._raf);
  if (reduce || !Number.isFinite(to)) {
    el.textContent = fmt(to);
    return;
  }
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / ms);
    el.textContent = fmt(from + (to - from) * ease(p));
    if (p < 1) el._raf = requestAnimationFrame(step);
    else el.textContent = fmt(to);
  };
  el._raf = requestAnimationFrame(step);
}
