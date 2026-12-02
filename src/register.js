// Register: every external fact is exactly one record.
// state: "stated" | "absent" | "unconfirmed"
// Flip a record by editing it here; nothing else in the page hardcodes these facts.

export const REG = {
  project: {
    state: "stated",
    name: "Fortis",
    domain: "fortisagent.xyz",
    url: "https://fortisagent.xyz",
    logo: "/assets/logo-64.png",
  },
  chain: {
    state: "stated",
    name: "Elysium",
    rpc: "https://rpc.elysium.kinetiq.xyz",
    chainId: 99901,
    chainHex: "0x1863d",
    currency: "HYPE",
    explorer: "https://explorer.elysium.kinetiq.xyz",
  },
  // Contract address. Absent until the owner states it.
  ca: { state: "absent", value: "" },
  // Social links: store the URL, derive the handle. No href while unstated.
  x: { state: "absent", url: "" },
  github: { state: "absent", url: "" },
  // Market feed follows this record only. CA state has zero effect on it.
  marketSource: {
    state: "stated",
    trending:
      "https://api.geckoterminal.com/api/v2/networks/elysium/trending_pools?include=base_token",
    ownPairs: "https://api.dexscreener.com/token-pairs/v1/elysium/",
  },
};

// Gate: a stated address is any 0x + 40 hex characters, either case.
// Checksum casing is not enforced, and hex input is never rejected wholesale.
// A record marked stated whose value is not well-formed degrades to "unconfirmed"
// (shown, copyable, but never used for a market lookup) instead of vanishing.
const HEX40 = /^0x[0-9a-fA-F]{40}$/;
export const isAddress = (v) => typeof v === "string" && HEX40.test(v.trim());

export function resolveCA() {
  const r = REG.ca;
  const v = (r.value || "").trim();
  if (r.state === "stated" && isAddress(v)) return { branch: "stated", address: v };
  if ((r.state === "stated" || r.state === "unconfirmed") && v) return { branch: "unconfirmed", address: v };
  return { branch: "absent", address: "" };
}

// Link rule: href only when the record is stated and carries a URL.
export function linkOf(rec) {
  return rec && rec.state === "stated" && /^https:\/\//.test(rec.url || "") ? rec.url : null;
}

// Handle is derived from the stored URL, never stored on its own.
export function handleOf(rec) {
  const u = linkOf(rec);
  if (!u) return "";
  try {
    const parts = new URL(u).pathname.split("/").filter(Boolean);
    return parts.join("/");
  } catch {
    return "";
  }
}

export const explorerAddress = (a) => `${REG.chain.explorer}/address/${a}`;

// Dotted lookup used by data-reg bindings in the page, e.g. "chain.chainId".
export const regGet = (path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), REG);
