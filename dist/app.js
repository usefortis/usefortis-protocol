import { REG, resolveCA, linkOf, handleOf, explorerAddress, regGet } from "./register.js";
import { startBackground } from "./bg.js";
import { startMarket, onMarket, view, setSort, animateNumber, fmtUsd, fmtCompact, fmtPct, dirOf } from "./market.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ICON = {
  // official X mark (24 grid)
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  // official GitHub Octicon mark-github (16 grid)
  github: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A1.5 1.5 0 0 1 6.5 5H15"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = document.createElement("textarea");
    t.value = text;
    t.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    t.remove();
    return ok;
  }
}
function flashBtn(btn, done) {
  btn.innerHTML = ICON.check;
  btn.classList.add("done");
  btn.setAttribute("aria-label", "Copied");
  setTimeout(() => { btn.innerHTML = ICON.copy; btn.classList.remove("done"); btn.setAttribute("aria-label", done); }, 1500);
}

/* ================= register -> DOM ================= */
function renderCA() {
  const ca = resolveCA();
  const box = $("#ca"), btn = $("#caBtn"), txt = $("#caText"), hint = $("#caHint"), ex = $("#caEx");
  box.dataset.branch = ca.branch;
  if (ca.branch === "absent") {
    txt.textContent = "0x" + "·".repeat(40);
    hint.textContent = "Awaiting announcement";
    btn.disabled = true;
    btn.setAttribute("aria-label", "Contract address not announced yet");
    ex.hidden = true;
  } else {
    txt.textContent = ca.address;
    hint.textContent = ca.branch === "stated" ? "Click to copy" : "Unconfirmed · click to copy";
    btn.disabled = false;
    btn.setAttribute("aria-label", "Copy contract address");
    btn.onclick = async () => {
      if (await copyText(ca.address)) {
        btn.classList.add("copied");
        hint.textContent = "Copied";
        hint.classList.add("copied");
        setTimeout(() => { hint.classList.remove("copied"); hint.textContent = ca.branch === "stated" ? "Click to copy" : "Unconfirmed · click to copy"; }, 1600);
      }
    };
    ex.href = explorerAddress(ca.address);
    ex.hidden = false;
  }
}

function renderSocial() {
  const defs = [
    ["x", REG.x, "X"],
    ["github", REG.github, "GitHub"],
  ];
  const html = defs.map(([k, rec, label]) => {
    const href = linkOf(rec);
    if (href) {
      const h = handleOf(rec);
      return `<a class="soc" href="${esc(href)}" target="_blank" rel="noreferrer noopener" aria-label="${label}: ${esc(h)}" title="${label}">${ICON[k]}</a>`;
    }
    return `<a class="soc" aria-disabled="true" aria-label="${label}, link not published yet" title="${label}: not published yet">${ICON[k]}</a>`;
  }).join("");
  $("#social").innerHTML = html;
  $("#socialFoot").innerHTML = html;
  // footer link list: same register records, href only when stated
  const items = [
    `<a href="${esc(REG.chain.explorer)}" target="_blank" rel="noreferrer noopener">Explorer ↗</a>`,
    ...defs.map(([, rec, label]) => {
      const href = linkOf(rec);
      return href ? `<a href="${esc(href)}" target="_blank" rel="noreferrer noopener">${label} ↗</a>` : `<span aria-disabled="true">${label} · not published yet</span>`;
    }),
  ];
  $("#footLinks").innerHTML = items.map((h) => `<li>${h}</li>`).join("");
}

// data-reg bindings: text comes from the register, never from the markup
function bindRegister() {
  $$("[data-reg]").forEach((el) => { const v = regGet(el.dataset.reg); if (v !== undefined) el.textContent = v; });
}

function renderNet() {
  const c = REG.chain;
  const items = [
    ["Network", esc(c.name)],
    ["Chain id", `${c.chainId} · ${c.chainHex}`],
    ["Currency", esc(c.currency)],
    ["RPC", `<span>${esc(c.rpc)}</span><button class="cp" type="button" data-copy="${esc(c.rpc)}" aria-label="Copy RPC address">${ICON.copy}</button>`],
    ["Explorer", `<a href="${esc(c.explorer)}" target="_blank" rel="noreferrer noopener">${esc(c.explorer.replace("https://", ""))}</a>`],
    ["Domain", esc(REG.project.domain)],
  ];
  $("#netList").innerHTML = items.map(([k, v]) => `<div class="it"><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  $$("#netList [data-copy]").forEach((b) => b.addEventListener("click", async () => { if (await copyText(b.dataset.copy)) flashBtn(b, "Copy RPC address"); }));

  const ca = resolveCA(), v = $("#netCa"), n = $("#netCaNote");
  if (ca.branch === "absent") {
    v.textContent = "Not announced yet";
    v.classList.add("off");
    n.textContent = "This card populates once the register states an address. Everything else on this page runs regardless.";
  } else {
    v.textContent = ca.address;
    v.classList.remove("off");
    n.innerHTML = ca.branch === "stated"
      ? `Inspect it via the <a class="u" href="${esc(explorerAddress(ca.address))}" target="_blank" rel="noreferrer noopener">explorer</a>.`
      : "Flagged unconfirmed within the register. Handle with care until confirmed.";
  }
}

/* ================= board ================= */
const LETTER = (s) => (String(s || "?").trim()[0] || "?").toUpperCase();

function rowHTML(i) {
  return `<div class="row sk" role="listitem" data-i="${i}">
    <span class="rk">${i + 1}</span>
    <div class="tok"><span class="logo"></span><div class="tname"><b class="fadein">&nbsp;</b><span class="fadein">&nbsp;</span><small class="mv fadein">&nbsp;</small></div></div>
    <span class="num px fadein">&nbsp;</span>
    <span class="num chg fadein">&nbsp;</span>
    <span class="num vol hide-sm fadein">&nbsp;</span>
    <span class="num liq hide-sm fadein">&nbsp;</span>
    <button class="cp" type="button" aria-label="Copy token address" disabled>${ICON.copy}</button>
  </div>`;
}

const board = $("#board");
board.innerHTML = Array.from({ length: 10 }, (_, i) => rowHTML(i)).join("");
const rows = $$(".row", board);
rows.forEach((r) => {
  const cells = { b: $("b", r), s: $(".tname span", r), mv: $(".mv", r), px: $(".px", r), chg: $(".chg", r), vol: $(".vol", r), liq: $(".liq", r), logo: $(".logo", r), cp: $(".cp", r) };
  r._c = cells;
  $$(".fadein", r).forEach((el, k) => el.style.setProperty("--i", r.dataset.i * 1 + (k ? 0 : 0)));
  cells.cp.addEventListener("click", async () => {
    if (!r._addr) return;
    if (await copyText(r._addr)) flashBtn(cells.cp, "Copy token address");
  });
});

function setLogo(row, d, brand) {
  const l = row._c.logo;
  l.className = "logo" + (brand ? " brand" : "");
  l.textContent = LETTER(d.symbol);
  const src = brand ? REG.project.logo : d.logo;
  if (src) {
    const img = new Image();
    img.alt = "";
    img.onload = () => { l.textContent = ""; l.appendChild(img); };
    img.onerror = () => { /* letter tile stays */ };
    img.src = src;
  }
}

function setNum(row, name, val, fmt, first, keyChanged, withDir) {
  const el = row._c[name];
  const prev = row._v?.[name];
  row._v = row._v || {};
  row._v[name] = val;
  if (withDir) {
    el.classList.toggle("up", dirOf(val) === "up" && Number.isFinite(val));
    el.classList.toggle("down", dirOf(val) === "down" && Number.isFinite(val));
  }
  if (!Number.isFinite(val)) { el.textContent = "—"; return; }
  if (first || keyChanged || !Number.isFinite(prev)) {
    animateNumber(el, val, fmt, { from: first ? 0 : val });
  } else if (prev !== val) {
    animateNumber(el, val, fmt, { from: prev, ms: 700 });
    el.classList.remove("flash-up", "flash-down");
    void el.offsetWidth;
    el.classList.add(val > prev ? "flash-up" : "flash-down");
  }
}

function fillRow(row, d, { brand = false } = {}) {
  const first = row.classList.contains("sk") || row.classList.contains("fail");
  const keyChanged = row._key !== d.key;
  if (keyChanged) {
    row._key = d.key;
    row._addr = d.address;
    row._c.b.textContent = d.symbol;
    row._c.s.textContent = d.name;
    setLogo(row, d, brand);
  }
  row._c.cp.disabled = false;
  setNum(row, "px", d.price, fmtUsd, first, keyChanged, false);
  setNum(row, "chg", d.change, fmtPct, first, keyChanged, true);
  setNum(row, "vol", d.volume, fmtCompact, first, keyChanged, false);
  setNum(row, "liq", d.liquidity, fmtCompact, first, keyChanged, false);
  row._c.mv.textContent = `Vol ${fmtCompact(d.volume)} · Liq ${fmtCompact(d.liquidity)}`;
  if (first) {
    row.classList.remove("sk", "fail", "pending");
    requestAnimationFrame(() => requestAnimationFrame(() => row.classList.add("ready")));
  }
}

function failRow(row) {
  if (row._key) return; // keep last good data on screen
  row.classList.remove("sk");
  row.classList.add("fail", "ready");
  const c = row._c;
  c.b.textContent = "—"; c.s.textContent = "unavailable"; c.mv.textContent = "—";
  ["px", "chg", "vol", "liq"].forEach((k) => (c[k].textContent = "—"));
  c.logo.className = "logo"; c.logo.textContent = "–";
}

function pendingOwn(row, label) {
  if (row._key === "own-pending" && row._label === label) return; // already placed, leave the DOM alone
  row._label = label;
  row.classList.remove("sk", "fail");
  row.classList.add("own", "pending", "ready");
  row._key = "own-pending";
  row._addr = "";
  const c = row._c;
  c.b.textContent = REG.project.name.toUpperCase();
  c.s.textContent = label;
  c.mv.textContent = label;
  // brand mark placeholder: the logo image itself, never a letter tile
  c.logo.className = "logo brand";
  c.logo.textContent = "";
  const img = new Image();
  img.alt = "";
  img.src = REG.project.logo;
  c.logo.appendChild(img);
  row.setAttribute("aria-disabled", "true");
  ["px", "chg", "vol", "liq"].forEach((k) => (c[k].textContent = "· · · · ·"));
  c.cp.disabled = true;
}

function renderBoard(v) {
  const ownRow = rows[0];
  if (v.ca.branch !== "stated") {
    pendingOwn(ownRow, v.ca.branch === "unconfirmed" ? "Address unconfirmed" : "Awaiting contract");
  } else {
    ownRow.classList.add("own");
    ownRow.classList.remove("pending");
    ownRow.removeAttribute("aria-disabled");
    if (ownRow._key === "own-pending") { ownRow._key = null; ownRow.classList.add("sk"); }
    if (v.own) fillRow(ownRow, v.own, { brand: true });
    else if (v.ownErr) failRow(ownRow);
  }
  if (v.trending) {
    v.trending.forEach((d, i) => fillRow(rows[i + 1], d));
    // feed returned fewer than nine usable pools: leave no skeletons behind
    rows.slice(v.trending.length + 1).forEach(failRow);
  }
  else if (v.trendingErr) rows.slice(1).forEach(failRow);

  // feed pill + note
  const pill = $("#feedState").parentElement, st = $("#feedState"), note = $("#boardNote");
  if (v.trending) {
    st.textContent = v.trendingErr ? "Reconnecting" : "Live";
    pill.classList.remove("err");
    note.textContent = v.trendingErr ? "Feed hiccup. Showing the last good numbers during retries." : "";
    note.classList.toggle("bad", false);
  } else if (v.trendingErr) {
    st.textContent = "Feed offline";
    pill.classList.add("err");
    note.textContent = "Source unreachable. Retrying automatically; rows fill in when it answers.";
    note.classList.add("bad");
  }
  if (v.ca.branch === "stated" && v.ownErr && !v.own) {
    note.textContent = (note.textContent ? note.textContent + " " : "") + `The ${REG.project.name} pair could not be read yet.`;
  }
}

/* ================= ticker ================= */
const track = $("#tickerTrack");
let tkSig = "";
function tkItem(d, i) {
  return `<span class="tk" data-k="${i}"><b>${esc(d.symbol)}</b><span class="px">${d.price === undefined ? "· · ·" : esc(fmtUsd(d.price))}</span><span class="c ${Number.isFinite(d.change) ? dirOf(d.change) : ""}">${d.change === undefined ? "· · ·" : esc(fmtPct(d.change))}</span></span>`;
}
function renderTicker(v) {
  const items = [];
  if (v.ca.branch === "stated" && v.own) items.push(v.own);
  else items.push({ symbol: REG.project.name.toUpperCase(), price: undefined, change: undefined, key: "own" });
  if (v.trending) items.push(...v.trending);
  const sig = items.map((d) => d.key).join("|");
  if (sig !== tkSig) {
    tkSig = sig;
    const one = items.length > 1 ? items : [...items, ...Array.from({ length: 7 }, () => ({ symbol: "· · ·", price: undefined, change: undefined, key: "·" }))];
    const set = one.map(tkItem).join("");
    track.innerHTML = set + set.replace(/class="tk"/g, 'class="tk" aria-hidden="true"');
  } else {
    // same members: update text in place so the marquee does not jump
    $$(".tk", track).forEach((el, k) => {
      const d = items[k % items.length];
      if (!d || d.price === undefined) return;
      $(".px", el).textContent = fmtUsd(d.price);
      const c = $(".c", el);
      c.textContent = fmtPct(d.change);
      c.className = "c " + (Number.isFinite(d.change) ? dirOf(d.change) : "");
    });
  }
}

/* ================= wiring ================= */
renderCA();
renderSocial();
renderNet();
bindRegister();
if (startBackground($("#bgfx"))) document.body.classList.add("gl");

// hero preview tabs (illustration copy only)
{
  const lines = [
    "Buy dips across busy pools, cap every position near twenty percent, step aside following modest losses.",
    "Replayed across past candles: equity curve, deepest drawdown, each simulated fill, laid out for review.",
    "Simulation first. Live orders stay locked until you say the rehearsal numbers are good enough.",
  ];
  const t = $("#heroText");
  const set = (k) => { $$("#heroTabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.k === String(k)))); t.textContent = lines[k]; };
  $$("#heroTabs button").forEach((b) => b.addEventListener("click", () => set(+b.dataset.k)));
  set(0);
}

$$(".tabs button").forEach((b) => b.addEventListener("click", () => {
  $$(".tabs button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
  setSort(b.dataset.sort);
}));

onMarket((v) => { renderBoard(v); renderTicker(v); });
{ const v = view(); renderBoard(v); renderTicker(v); }
startMarket();

/* ================= motion ================= */
// scroll reveal
{
  const els = $$(".reveal");
  if (reduce || !("IntersectionObserver" in window)) els.forEach((e) => e.classList.add("in"));
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
    els.forEach((e) => io.observe(e));
  }
}
// tile count-up
{
  const tiles = $$("[data-count]");
  const run = (el) => {
    const to = +el.dataset.count, suf = el.dataset.suffix || "";
    animateNumber(el, to, (n) => Math.round(n) + suf, { ms: 1400 });
  };
  if (reduce || !("IntersectionObserver" in window)) tiles.forEach((el) => (el.textContent = el.dataset.count + (el.dataset.suffix || "")));
  else {
    tiles.forEach((el) => (el.textContent = "0" + (el.dataset.suffix || "")));
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { run(e.target); io.unobserve(e.target); } }), { threshold: 0.6 });
    tiles.forEach((el) => io.observe(el));
  }
}
// spotlight
if (!reduce) document.addEventListener("pointermove", (e) => {
  const t = e.target.closest?.("[data-spot], .row");
  if (!t) return;
  const r = t.getBoundingClientRect();
  t.style.setProperty("--mx", e.clientX - r.left + "px");
  t.style.setProperty("--my", e.clientY - r.top + "px");
}, { passive: true });
// progress bar + parallax
{
  const bar = $("#progress");
  const layers = $$("[data-depth]");
  let px = 0, py = 0, raf = 0;
  const frame = () => {
    raf = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    if (reduce) return;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    if (reduce || scrollY > innerHeight * 1.2) return;
    layers.forEach((el) => {
      const d = +el.dataset.depth;
      el.style.translate = `${(px * d * 40).toFixed(1)}px ${(scrollY * d * -0.6 + py * d * 30).toFixed(1)}px`;
    });
  };
  const req = () => { if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener("scroll", req, { passive: true });
  addEventListener("resize", req);
  if (!reduce) addEventListener("pointermove", (e) => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; req(); }, { passive: true });
  frame();
}
// mobile menu
{
  const b = $("#burger"), n = $("#navLinks");
  const set = (o) => { b.setAttribute("aria-expanded", String(o)); b.setAttribute("aria-label", o ? "Close menu" : "Open menu"); n.classList.toggle("open", o); };
  b.addEventListener("click", () => set(b.getAttribute("aria-expanded") !== "true"));
  n.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
}
