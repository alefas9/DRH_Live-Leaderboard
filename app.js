// DRH Leaderboard — UI logic (vanilla JS, no framework)
// Multi-class aware: all season/leaderboard sections follow `activeClass`.
/* global initData, classLabel */

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

// Resolver για CSS tokens σε canvas contexts (το canvas δεν αναγνωρίζει var())
const cssVar = (name, fallback) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

const initials = (name) => String(name || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?";
// Bot timestamps είναι naive ISO ΧΩΡΙΣ timezone — τα ερμηνεύουμε ως UTC (το bot τρέχει σε UTC)
// και ο browser τα δείχνει σε τοπική ώρα. Date-only strings περνούν ως έχουν.
const parseTs = (s) => { s = String(s || ""); return new Date((/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) || !s.includes("T")) ? s : s + "Z"); };
// Avatar source priority: verified feed pilots[].avatar_url, then avatars map,
// then the bundled local image, and finally initials. No automatic Discord refresh.
let ACTIVE_AVATAR_DATA = null;
const AV_CACHE = {};
const pilotKey = (name) => String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
function avatarUrl(pilot) {
  const raw = ACTIVE_AVATAR_DATA;
  const pilots = raw?.pilots || {};
  const key = pilotKey(pilot);
  const profile = Object.entries(pilots).find(([id, p]) =>
    pilotKey(id) === key || pilotKey(p?.callsign) === key || pilotKey(p?.pilot_id) === key
  )?.[1];
  const mapping = raw?.avatars || {};
  const mapped = Object.entries(mapping).find(([id]) => pilotKey(id) === key)?.[1];
  const candidate = profile?.avatar_url || mapped;
  if (typeof candidate !== "string") return null;
  try {
    const url = new URL(candidate, location.href);
    // HTTPS remote avatars only: prevent mixed content on a future HTTPS deployment.
    // Same-origin bundled paths are allowed, but not arbitrary cross-origin HTTP.
    if (url.protocol === "https:") return url.href;
    if (url.protocol === "http:" && url.origin === location.origin &&
        candidate.startsWith("avatars/")) return url.href;
    return null;
  } catch { return null; }
}
function loadPilotAvatar(pilot, onSuccess) {
  const remote = avatarUrl(pilot);
  const local = "avatars/" + encodeURIComponent(pilot) + ".png";
  const sources = remote ? [remote, local] : [local];
  let index = 0;
  const attempt = () => {
    if (index >= sources.length) return;
    const img = new Image();
    img.alt = pilot;
    img.onload = () => onSuccess(img);
    img.onerror = attempt;
    img.src = sources[index++];
  };
  attempt();
}
const avHtml = (pilot) => `<span class="pav" data-av="${esc(pilot)}">${esc(initials(pilot))}</span>`;
function hydrateAvatars(root) {
  (root || document).querySelectorAll(".pav[data-av]").forEach(el => {
    const pilot = el.dataset.av;
    if (!pilot || el.classList.contains("has-img")) return;
    const source = avatarUrl(pilot) || "avatars/" + encodeURIComponent(pilot) + ".png";
    if (AV_CACHE[pilot] === source + "|failed") return;
    loadPilotAvatar(pilot, im => {
      if (!el.isConnected) return;
      AV_CACHE[pilot] = source + "|loaded";
      el.textContent = ""; el.appendChild(im); el.classList.add("has-img");
    });
  });
}
const fmtTime = t => {
  const n = lapNumber(t);
  if (!Number.isFinite(n)) return "—";
  const ms = Math.round(n * 1000);
  return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2,"0")}.${String(ms % 1000).padStart(3,"0")}`;
};
const fmtGap = t => {
  const n = numeric(t);
  if (!Number.isFinite(n)) return "—";
  const ms = Math.round(Math.abs(n)*1000);
  const v = ms >= 60000 ? fmtTime(ms/1000) : (ms/1000).toFixed(3);
  return (n < 0 ? "−" : "+") + v + "s";
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function heroTitle() {
  const el = $("#hero-title");
  if (!el || !el.dataset.text) return; // v9: στατικός τίτλος στο markup
  const text = el.dataset.text;
  const words = text.split(" ");
  let i = 0;
  words.forEach((word, wi) => {
    const isLast = wi === words.length - 1; // gradient/outline στην τελευταία λέξη ("HELLAS")
    const w = document.createElement("span");
    w.style.display = "inline-block";
    w.style.whiteSpace = "nowrap";
    for (const ch of word) {
      const s = document.createElement("span");
      s.className = "l" + (isLast ? " grad" : "");
      s.textContent = ch;
      s.style.animationDelay = (0.35 + i * 0.045) + "s";
      w.appendChild(s); i++;
    }
    el.appendChild(w);
    el.appendChild(document.createTextNode(" "));
  });
}

// ------------------------------------------------------------- class switcher
let activeClass = null; // set in main() from state.classes[0]

function buildClassBar(st) {
  const bar = $("#class-bar");
  const pills = $("#class-pills");
  if (st.classes.length < 2) { bar.style.display = "none"; return; }
  bar.style.display = "flex";
  pills.innerHTML = st.classes.map(c =>
    `<button class="pill cls-pill${c === activeClass ? " on" : ""}" data-cls="${esc(c)}">${esc(classLabel(c))}</button>`
  ).join("");
}

// ----------------------------------------------------------------- hero: nav tele + fastest lap card + status bar
function buildHeroStats(d, raw, isErr) {
  const trackName = d.trackDisplay || d.currentTrack || raw.current_track || "—";
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };

  // nav telemetry
  set("#hud-season", raw.season || "—");
  set("#hud-round", d.weekNo != null ? "W" + String(d.weekNo).padStart(2, "0") : "—");
  set("#hud-track", String(trackName).toUpperCase());

  // fastest lap card (κάτω δεξιά)
  const lead = (d.currentLb || []).find(r => Number.isFinite(lapNumber(r.time))) || null;
  set("#fl-kick", "THE CURRENT GRID / " + String(d.cls || "").toUpperCase());
  set("#fl-name", lead ? lead.pilot : "—");
  set("#fl-time", fmtTime(lead?.time));
  set("#fl-track", trackName);

  // bottom status bar
  set("#tk-track", trackName);
  set("#tk-leader", lead ? lead.pilot : "—");
  set("#tk-best", fmtTime(lead?.time));
  set("#tk-title", d.titleFight && d.titleFight.a ? d.titleFight.a.pilot : "—");
  const pilots = new Set(d.weeks.flatMap(w => w.results.map(r => r.pilot)));
  (d.standings || []).forEach(s => pilots.add(s.pilot));
  set("#tk-pilots", pilots.size || (d.standings || []).length || "—");
  const sync = $("#tk-sync");
  if (sync) { sync.textContent = isErr ? "SNAPSHOT" : "CONNECTED"; sync.style.color = isErr ? "var(--yellow)" : "var(--emerald)"; }
}

// ---------------------------------------------------------------- weekly race countdown
// SimRush starts every Saturday at 18:00 Europe/Athens. This is a website
// schedule, not an inferred or fabricated Race Director announcement.
// Intl handles EET/EEST changes; no hardcoded UTC offset or bot dependency.
const countdown = { target: 0, started: false, tick: null };
const ATHENS_TZ = "Europe/Athens";
const athensParts = (instant) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ATHENS_TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date(instant));
  return Object.fromEntries(parts.filter(x => x.type !== "literal").map(x => [x.type, Number(x.value)]));
};
function athensWallTimeUtc(y, m, d, hour) {
  const wall = Date.UTC(y, m - 1, d, hour);
  let guess = wall - 2 * 3600000;
  // Convert the desired Athens wall clock to an absolute instant, including DST.
  for (let i = 0; i < 3; i++) {
    const p = athensParts(guess);
    const observed = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess += wall - observed;
  }
  return guess;
}
function nextSaturdayRace(now = Date.now()) {
  const p = athensParts(now);
  const dayOfWeek = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  const daysAhead = (6 - dayOfWeek + 7) % 7;
  const date = new Date(Date.UTC(p.year, p.month - 1, p.day + daysAhead));
  let target = athensWallTimeUtc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), 18);
  if (target <= now) {
    const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 7));
    target = athensWallTimeUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 18);
  }
  return target;
}
function startCountdown() {
  const date = $("#cd-date");
  const digits = $("#cd-digits");
  if (!digits) return;
  function tick() {
    const now = Date.now();
    if (!countdown.target || countdown.target <= now) {
      countdown.target = nextSaturdayRace(now);
      if (date) date.textContent = new Intl.DateTimeFormat("el-GR", {
        timeZone: ATHENS_TZ, weekday: "long", day: "numeric", month: "short",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23"
      }).format(new Date(countdown.target)) + " · ώρα Ελλάδας";
    }
    const ms = Math.max(0, countdown.target - now);
    const dd = Math.floor(ms / 864e5), hh = Math.floor(ms % 864e5 / 36e5);
    const mm = Math.floor(ms % 36e5 / 6e4), ss = Math.floor(ms % 6e4 / 1e3);
    digits.textContent = `${String(dd).padStart(2, "0")}D ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
    const d2 = $("#cd2-d"), h2 = $("#cd2-h"), m2 = $("#cd2-m");
    if (d2) d2.textContent = String(dd).padStart(2, "0");
    if (h2) h2.textContent = String(hh).padStart(2, "0");
    if (m2) m2.textContent = String(mm).padStart(2, "0");
  }
  if (countdown.started) { countdown.tick(); return; }
  countdown.started = true;
  countdown.tick = tick;
  tick();
  setInterval(tick, 1000);
}

// --------------------------------------------------------------- title fight
function buildTitleFight(d, raw) {
  const wrap = $(".tf-wrap");
  if (!wrap) return;
  const { a, b, c, gap } = d.titleFight;
  if (!a) { wrap.style.display = "none"; return; }
  wrap.style.display = "";
  const ghost = $("#tf-ghost"); if (ghost) ghost.textContent = "TITLE/" + (raw && raw.season ? raw.season : "2026");
  const arena = $("#tf-grid");
  const nameA = $("#tf-name-a"), nameB = $("#tf-name-b"), nameC = $("#tf-name-c");
  const third = !!(c && a && Number(a.points) - Number(c.points) <= 10);
  wrap.classList.toggle("tf-three-way", third);
  if (nameC) { nameC.hidden = !third; if (!third) nameC.dataset.pilot = ""; }
  const h2 = wrap.querySelector(".tf-h");
  if (h2) h2.textContent = !b ? "ΕΝΑΣ ΠΙΛΟΤΟΣ. ΑΝΑΜΟΝΗ ΑΝΤΙΠΑΛΟΥ." : third ? "ΤΡΕΙΣ ΠΙΛΟΤΟΙ. ΕΝΑΣ ΤΙΤΛΟΣ." : "ΔΥΟ ΠΙΛΟΤΟΙ. ΕΝΑΣ ΤΙΤΛΟΣ.";
  const setName = (el, p) => { el.textContent = p || "—"; el.dataset.pilot = p || ""; };
  if (!b) {
    arena.innerHTML = `<div class="tf-side a">${avHtml(a.pilot)}</div><div class="tf-vs2">👑</div><div class="tf-side b"><span class="pav tf-placeholder-avatar">?</span></div>`;
    setName(nameA, a.pilot); setName(nameB, null);
    requestAnimationFrame(() => { $("#tf-pa").style.width = "100%"; $("#tf-pb").style.width = "0%"; const pc = $(".tf-bar2 .pc"); if (pc) pc.style.width = "0%"; });
    $("#tf-cap").textContent = `${a.points} POINTS · ΠΕΡΙΜΕΝΕΙ ΑΝΤΙΠΑΛΟ · ${classLabel(d.cls).toUpperCase()}`;
    const mn = $("#margin-n"); if (mn) mn.textContent = "—";
    hydrateAvatars(arena);
    window.DRH_ARTIFACTS?.renderChampionship({ a, b, c, third: false, season: raw?.season || d.season || "2026", cls: d.cls });
    return;
  }
  arena.innerHTML = third
    ? `<div class="tf-side a">${avHtml(a.pilot)}</div><div class="tf-vs2" aria-hidden="true">VS</div><div class="tf-side c">${avHtml(c.pilot)}</div><div class="tf-vs2" aria-hidden="true">VS</div><div class="tf-side b">${avHtml(b.pilot)}</div>`
    : `<div class="tf-side a">${avHtml(a.pilot)}</div><div class="tf-vs2">VS</div><div class="tf-side b">${avHtml(b.pilot)}</div>`;
  setName(nameA, a.pilot); setName(nameB, b.pilot);
  if (third) setName(nameC, c.pilot);
  const tot = a.points + b.points + (third ? c.points : 0) || 1;
  requestAnimationFrame(() => {
    $("#tf-pa").style.width = (a.points / tot * 100) + "%";
    $("#tf-pb").style.width = (b.points / tot * 100) + "%";
    const pc = $(".tf-bar2 .pc"); if (pc) pc.style.width = third ? (c.points / tot * 100) + "%" : "0%";
  });
  $("#tf-cap").textContent = third ? `${a.points} — ${b.points} — ${c.points} POINTS · 1ος–3ος: ${a.points - c.points} βαθμοί` : `${a.points} — ${b.points} POINTS · ${gap} βαθμοί διαφορά`;
  const mn = $("#margin-n"); if (mn) mn.textContent = String(gap).padStart(2, "0");
  hydrateAvatars(arena);
  window.DRH_ARTIFACTS?.renderChampionship({ a, b, c, third, season: raw?.season || d.season || "2026", cls: d.cls });
}

// ------------------------------------------------------------- leaderboard
let lbMode = "current", lbExpanded = false;
const prevRanksByKey = {}; // per class+mode — movement arrows

// Historical championship points are taken only from completed exported rounds.
function progressionData(d, raw) {
  const weeks = d.weeks.filter(w => w.season == null || String(w.season) === String(raw.season)).slice().sort((a,b) => (a.week ?? a.n) - (b.week ?? b.n));
  const top = d.standings.slice(0,6);
  const totals = new Map(), series = top.map(r => ({pilot:r.pilot, points:[], ranks:[]}));
  if (!weeks.length || !top.length || weeks.some(w => !w.results.length || w.results.some(r => r.points == null || !Number.isFinite(Number(r.points))))) return null;
  for (const w of weeks) {
    for (const r of w.results) totals.set(r.pilot,(totals.get(r.pilot)||0)+Number(r.points));
    for (const t of series) {
      const p = totals.get(t.pilot);
      t.points.push(p ?? 0);
      t.ranks.push(p == null ? null : 1 + [...totals.values()].filter(v => v > p).length);
    }
  }
  if (top.some(r => Number(r.points) !== totals.get(r.pilot))) return null;
  return {weeks,series};
}
function renderProgression(d, raw) {
  const el = $("#lb-progression"), data = progressionData(d,raw);
  if (!data) { el.textContent = "Δεν υπάρχουν πλήρη, συμφωνημένα ιστορικά δεδομένα βαθμολογίας."; return; }
  const {weeks,series} = data;
  const colors = ["var(--yellow)","var(--rc-text)","var(--rc-muted)","var(--rc-muted)","var(--rc-muted)","var(--rc-muted)"];
  const dashes = ["none","none","6 3","2 3","10 3 2 3","1 4"];
  const W = Math.max(220, Math.floor(el.clientWidth || 640));
  el.dataset.chartWidth = W;
  const chart = (key,title) => {
    const rank = key === "ranks", max = Math.max(1,...series.flatMap(t=>t[key].filter(v=>v!=null)));
    const x = i => 36 + i * ((W - 52) / Math.max(1,weeks.length-1));
    const y = v => rank ? 20+(v-1)*180/Math.max(1,max-1) : 200-v*180/max;
    const ticks = rank ? [...new Set([1,Math.ceil(max/2),max])] : [...new Set([0,Math.round(max/2),max])];
    const skip = Math.max(1,Math.ceil((weeks.length-1)*36/Math.max(1,W-52)));
    const last = weeks.length-1;
    const label = (w,i) => i===last || (i%skip===0 && (last-i)*(W-52)/Math.max(1,last)>=32);
    const summary = series.map(t => `${t.pilot}: ${t[key].map((v,i)=>`W${weeks[i].week??weeks[i].n} ${v??"—"}`).join(", ")}`).join("; ");
    return `<section class="progress-chart"><h4>${title}</h4><svg viewBox="0 0 ${W} 240" role="img" aria-label="${esc(title + '. ' + summary)}">${ticks.map(v=>`<text x="3" y="${y(v)+4}">${rank?'P':''}${v}</text>`).join('')}${weeks.map((w,i)=>label(w,i)?`<text x="${x(i)}" y="228" text-anchor="middle">W${w.week??w.n}</text>`:'').join('')}${series.map((t,i)=>{const vals=t[key];let path='',prev=false;vals.forEach((v,j)=>{if(v==null){prev=false;return;}path+=`${prev?'L':'M'}${x(j)} ${y(v)} `;prev=true;});return `<g stroke="${colors[i]}" fill="${colors[i]}"><path d="${path}" fill="none" stroke-dasharray="${dashes[i]}" stroke-width="${i===0?2:1.5}" vector-effect="non-scaling-stroke"/>${vals.map((v,j)=>v==null?'':`<circle cx="${x(j)}" cy="${y(v)}" r="2.5"><title>${esc(t.pilot)} · W${weeks[j].week??weeks[j].n} · ${rank?'P':''}${v}</title></circle>`).join('')}</g>`;}).join('')}</svg></section>`;
  };
  el.innerHTML = `<div class="progress-legend">${series.map((t,i)=>`<span style="color:${colors[i]}"><svg width="20" height="12" aria-hidden="true"><path d="M0 6H20" stroke="currentColor" stroke-width="2" stroke-dasharray="${dashes[i]}"/></svg>${i+1}. ${esc(t.pilot)} · ${t.points.at(-1)} PTS</span>`).join('')}</div>${chart('ranks','POSITION HISTORY')}${chart('points','CUMULATIVE POINTS')}<p class="mono progress-note">TOP 6 CURRENT STANDINGS · COMPLETED ROUNDS · EQUAL POINTS SHARE RANK</p>`;
}

function buildLeaderboard(d, raw, isErr) {
  const cur = d.currentLb;
  const sea = d.standings;
  const trackName = d.trackDisplay || d.currentTrack || raw.current_track || "—";
  const feedState = window.__drhFeedStatus || (isErr ? "snapshot" : "verified");
  const lcTag = $("#live-class-tag");
  if (lcTag) {
    lcTag.textContent = String(d.cls || "").toUpperCase() + " / CURRENT GRID";
    // §3: το class label ανεβαίνει πάνω από τον πίνακα, δίπλα στο CLASSIFICATION.
    const lcHead = document.querySelector("#timing .lc-head");
    if (lcHead && lcTag.parentElement !== lcHead) lcHead.appendChild(lcTag);
  }
  const ltWeek = $("#lt-week"); if (ltWeek) ltWeek.textContent = "WEEK " + (d.weekNo != null ? d.weekNo : "—");
  const rcTrack = $("#rc-track"); if (rcTrack) rcTrack.textContent = String(trackName).toUpperCase();
  const rcGhost = $("#rc-ghost"); if (rcGhost) rcGhost.textContent = String(d.weekNo != null ? d.weekNo : "—").padStart(2, "0");
  window.DRH_ARTIFACTS?.renderRegistry({ trackName, d, raw, feedState, field: cur.length });

  // rounds line + season intelligence tiles
  const rounds = d.roundsCompleted != null ? d.roundsCompleted : d.weeks.length;
  const rl = $("#rounds-line"); if (rl) rl.textContent = String(rounds).padStart(2, "0") + " COMPLETED ROUNDS · " + (raw.season || "2026") + " SEASON";
  const pilots = new Set(d.weeks.flatMap(w => w.results.map(r => r.pilot)));
  (sea || []).forEach(s => pilots.add(s.pilot));
  const impr = d.weeks.reduce((s, w) => s + (w.pbs != null ? w.pbs : (w.records || 0)), 0);
  const setT = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  setT("#it-pilots", pilots.size || "—");
  setT("#it-grid", cur.length || "—");
  setT("#it-rounds", rounds);
  setT("#it-impr", impr > 0 ? impr : (d.weeks.some(w => w.pbs != null) ? "0" : "—"));

  const progression = lbMode === "progression";
  $("#lb-progression").hidden = !progression;
  $("#lb-body").hidden = progression;
  if (progression) {
    $("#lb-head").style.display = "none";
    $("#lb-more").style.display = "none";
    $("#drh-timing-context").textContent = "SEASON PROGRESSION · TOP 6";
    renderProgression(d, raw);
    return;
  }

  // Week = gap from preceding rival + percent behind leader; Season = points behind leader.
  let rows;
  if (lbMode === "current") {
    const leaderIndex = cur.findIndex(r=>Number.isFinite(lapNumber(r.time)));
    const leader = lapNumber(cur[leaderIndex]?.time);
    let timedRank = 0;
    rows = cur.map((r, i) => {
      const time = lapNumber(r.time);
      const previous = i > 0 ? lapNumber(cur[i - 1].time) : NaN;
      const rivalGap = i && Number.isFinite(time) && Number.isFinite(previous) ? (Math.round(time*1000) - Math.round(previous*1000))/1000 : null;
      const percent = i && Number.isFinite(time) && Number.isFinite(leader) && leader > 0 ? (time - leader) / leader * 100 : null;
      return { ...r, rank: Number.isFinite(time) ? ++timedRank : null,
        gap: i === 0 ? "—" : (rivalGap != null ? fmtGap(rivalGap) : "—"),
        percent: i === leaderIndex ? "—" : (percent != null ? (percent < 0 ? "−" : "+") + Math.abs(percent).toFixed(1) + "%" : "—"),
        far: rivalGap != null && rivalGap > 1,
        val: fmtTime(r.time), quad: r.quad || "" };
    });
  } else {
    const leadPts = sea.length ? Number(sea[0].points) || 0 : 0;
    rows = sea.map((r, i) => ({ ...r, rank: i + 1,
      gap: i === 0 ? "—" : "−" + Math.max(0, leadPts - (Number(r.points) || 0)),
      percent: null, far: false,
      val: (Number(r.points) || 0) + " PTS", quad: `${r.wins || 0}W · ${r.podiums || 0}P` }));
  }
  const head = $("#lb-head");
  if (head) head.innerHTML = lbMode === "current"
    ? '<span>POS</span><span>PILOT / QUAD</span><span>WEEKLY TITLE</span><span>GAP TO PREV</span><span>% TO LEADER</span><span>TIME</span>'
    : '<span>POS</span><span>PILOT</span><span>GAP TO LEADER</span><span>POINTS</span>';
  if (head) head.classList.toggle("season", lbMode === "season");
  const timingContext = $("#drh-timing-context");
  if (timingContext) timingContext.textContent = lbMode === "season" ? `SEASON STANDINGS · AFTER ROUND ${d.roundsCompleted ?? "—"}` : `WEEK ${d.weekNo ?? "—"} · LIVE TIMING`;
  if (!rows.length) {
    $("#lb-body").innerHTML = `<div class="dr-empty" style="padding:28px 10px;text-align:center">Κανένας χρόνος ακόμα σε αυτή την κατηγορία — το track είναι ανοιχτό! 🏁</div>`;
    $("#lb-more").style.display = "none";
    const lh0 = $("#lb-head"); if (lh0) lh0.style.display = "none";
    return;
  }
  const lh = $("#lb-head"); if (lh) lh.style.display = "";
  $("#lb-body").classList.toggle("season", lbMode === "season");

  // RACE DIRECTOR column: official weekly title from the LAST COMPLETED week,
  // taken verbatim from the bot export (raw.weekly_titles). The site never
  // computes or infers titles from live timing statistics.
  const weeklyTitleByPilot = new Map();
  {
    const titleWeeks = Array.isArray(raw.weekly_titles) ? raw.weekly_titles.filter(w => w && Array.isArray(w.titles)) : [];
    const currentTrackKey = String(raw.current_track || d.currentTrack || "").toLowerCase();
    const completed = titleWeeks.filter(w => String(w.week || "").toLowerCase() !== currentTrackKey);
    completed.sort((a, b) => String(a.awarded_at || "").localeCompare(String(b.awarded_at || "")));
    const last = completed[completed.length - 1];
    if (last) {
      for (const t of last.titles) {
        if (!t || !Object.prototype.hasOwnProperty.call(DRH_WEEKLY_ICONS, t.title)) continue;
        const key = pilotKey(t.pilot || t.pilot_id);
        if (!key || weeklyTitleByPilot.has(key)) continue;
        weeklyTitleByPilot.set(key, { icon: DRH_WEEKLY_ICONS[t.title], title: t.title, desc: String(t.desc || ""), week: String(last.week || "") });
      }
    }
  }
  const weeklyTitleHtml = pilot => {
    const t = weeklyTitleByPilot.get(pilotKey(pilot));
    if (!t) return `<span class="lb-no-award">—</span>`;
    return `<span class="lb-award lb-award--title" title="${esc(t.title + " · " + t.week + (t.desc ? " · " + t.desc : ""))}"><span aria-hidden="true">${esc(t.icon)}</span> ${esc(t.title)}</span>`;
  };

  // list: πλήρης κατάταξη από το rank 1 — top 8 ορατά, οι υπόλοιποι με «ΕΜΦΑΝΙΣΗ ΟΛΩΝ»
  const showN = lbExpanded ? 999 : 8;
  $("#lb-body").innerHTML = rows.slice(0, showN).map(r => `
    <div class="lb-row ${r.rank == null ? "unranked" : "r"+r.rank}${r.far ? " far" : ""}">
      <span class="rk">${r.rank == null ? "—" : String(r.rank).padStart(2, "0")}</span>
      <span class="pl">${avHtml(r.pilot)}<span class="pl-tx"><button type="button" class="nm lb-pilot-button" data-pilot="${esc(r.pilot)}">${esc(r.pilot)}</button><span class="${lbMode === "season" ? "season-sub" : "qd"}">${esc(r.quad)}</span><span class="lb-awards lb-awards-inline">${weeklyTitleHtml(r.pilot)}</span></span></span>
      ${lbMode === "current" ? `<span class="lb-awards">${weeklyTitleHtml(r.pilot)}</span>` : ""}
      <span class="gap">${esc(r.gap)}</span>
      ${lbMode === "current" ? `<span class="percent">${esc(r.percent)}</span>` : ""}
      <span class="val">${esc(r.val)}</span>
    </div>`).join("");
  hydrateAvatars($("#lb-body"));
  const more = $("#lb-more");
  if (rows.length > 8) {
    more.style.display = "block";
    more.textContent = lbExpanded ? "ΕΜΦΑΝΙΣΗ ΛΙΓΟΤΕΡΩΝ ↑" : `ΕΜΦΑΝΙΣΗ ΟΛΩΝ (${rows.length}) ↓`;
  } else more.style.display = "none";
}

// ------------------------------------------------------------------ race director intelligence
function dayKey(v) {
  const dt = new Date(v);
  return isNaN(dt) ? null : dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
}

function pilotStreak(pilot, d) {
  const days = [...new Set((d.feed || [])
    .filter(r => r.pilot === pilot && r.date)
    .map(r => dayKey(r.date))
    .filter(Boolean))].sort();
  if (!days.length) return 0;
  let streak = 1;
  for (let i = days.length - 1; i > 0; i--) {
    const cur = new Date(days[i] + "T00:00:00");
    const prev = new Date(days[i - 1] + "T00:00:00");
    if ((cur - prev) / 864e5 === 1) streak++;
    else break;
  }
  return streak;
}

function pilotInsight(pilot, d, raw) {
  const rows = raw && raw.insights && Array.isArray(raw.insights.pilots) ? raw.insights.pilots : [];
  return rows.find(x => x.pilot === pilot && (!x.class || x.class === d.cls)) || null;
}

// Weekly titles are awarded exclusively by the bot after week close.
// The site must never infer or award titles from live timing statistics.
function pilotTitle(_pilot, _d, _raw) { return null; }

function rivalInfo(pilot, d) {
  const rows = d.currentLb || [];
  const idx = rows.findIndex(r => r.pilot === pilot);
  if (idx < 0) {
    const sIdx = d.standings.findIndex(r => r.pilot === pilot);
    if (sIdx < 0) return null;
    return { mode: "season", seasonRank: sIdx + 1, seasonAhead: d.standings[sIdx - 1] || null, seasonBehind: d.standings[sIdx + 1] || null };
  }
  const cur = rows[idx];
  const ahead = rows[idx - 1] || null;
  const behind = rows[idx + 1] || null;
  return {
    mode: "track", rank: idx + 1, cur,
    ahead, behind,
    gapAhead: ahead && Number.isFinite(lapNumber(cur.time)) && Number.isFinite(lapNumber(ahead.time)) ? (Math.round(cur.time*1000)-Math.round(ahead.time*1000))/1000 : null,
    gapBehind: behind && Number.isFinite(lapNumber(cur.time)) && Number.isFinite(lapNumber(behind.time)) ? (Math.round(behind.time*1000)-Math.round(cur.time*1000))/1000 : null
  };
}

function pilotQuests(pilot, d, raw) {
  const ins = pilotInsight(pilot, d, raw);
  const quests = [];
  const weeklyPbs = ins ? (ins.improvements || 0) : 0;
  if (!ins || !ins.time) {
    quests.push({ label: "Καταγραφή πρώτου χρόνου στο τρέχον track", done: 0, target: 1, note: "ο αγώνας ξεκινά από τον πρώτο γύρο" });
  } else {
    quests.push({ label: "3 βελτιώσεις αυτή την εβδομάδα", done: Math.min(3, weeklyPbs), target: 3, note: `${weeklyPbs}/3 ολοκληρώθηκαν` });
    if (ins.first_time != null && ins.first_time > 0) {
      const targetDrop = ins.first_time * 0.02;
      const dropped = Math.max(0, ins.first_time - ins.time);
      quests.push({ label: "Μείωση χρόνου κατά 2%", done: Math.min(targetDrop, dropped), target: targetDrop, note: dropped >= targetDrop ? "ολοκληρώθηκε" : `λείπουν ${(targetDrop - dropped).toFixed(3)}s` });
    }
  }
  const sIdx = d.standings.findIndex(x => x.pilot === pilot);
  if (sIdx > 0) {
    const ahead = d.standings[sIdx - 1];
    const gap = Math.max(0, (ahead.points || 0) - (d.standings[sIdx].points || 0)) + 1;
    quests.push({ label: `Προσπέρασε τον ${ahead.pilot} στη σεζόν`, done: 0, target: 1, note: `${gap} pts διαφορά` });
  } else if (sIdx === 0 && d.standings[1]) {
    quests.push({ label: "Κράτησε την κορυφή της σεζόν", done: 0, target: 1, note: `${d.standings[0].points - d.standings[1].points} pts μαξιλάρι` });
  }
  return quests.slice(0, 3);
}

function weeklyDigest(pilot, d, raw) {
  const p = d.profiles[pilot] || {};
  const ins = pilotInsight(pilot, d, raw);
  const title = pilotTitle(pilot, d, raw);
  const streak = pilotStreak(pilot, d);
  const parts = [];
  if (ins && ins.first_time != null && ins.time != null && ins.first_time > ins.time) {
    parts.push(`Ξεκίνησε στα ${fmtTime(ins.first_time)} και βρίσκεται στα ${fmtTime(ins.time)}`);
  } else if (ins && ins.time != null) {
    parts.push(`Έχει καταγράψει ${fmtTime(ins.time)} στο τρέχον track`);
  }
  if (ins && ins.pos_change_24h > 0) parts.push(`κέρδισε ${ins.pos_change_24h} ${ins.pos_change_24h === 1 ? "θέση" : "θέσεις"} στο 24ωρο`);
  if (ins && ins.improvements > 0) parts.push(`μετράει ${ins.improvements} ${ins.improvements === 1 ? "βελτίωση" : "βελτιώσεις"} αυτή την εβδομάδα`);
  if (streak >= 2) parts.push(`κρατάει streak ${streak} ημερών`);
  if (!parts.length && p.appearances) parts.push(`έχει ${p.appearances} εμφανίσεις και ${p.podiums || 0} podium finishes στη σεζόν`);
  if (!parts.length) return null;
  return { text: parts.join(" · ") + ".", title };
}

const RD_GENERAL_COLOR = "#a78bfa";
function renderDirectorBlock(pilot, d, raw) {
  const info = rivalInfo(pilot, d);
  if (!info) return "";
  let value = "—", detail = "", extra = "";
  const validTime = t => t != null && t !== "" && Number.isFinite(Number(t)) && Number(t) > 0;
  if (info.mode === "track") {
    if (!validTime(info.cur.time)) { value = "FIRST LAP"; detail = "Κατέγραψε τον πρώτο σου έγκυρο χρόνο στο τρέχον track."; }
    else if (info.ahead && validTime(info.cur.time) && validTime(info.ahead.time) && info.gapAhead >= 0) {
      // A tie is not an overtake. Display the improvement required at 1ms precision.
      const ms = Math.round(Number(info.cur.time)*1000) - Math.round(Number(info.ahead.time)*1000) + 1;
      value = fmtGap(-ms/1000);
      detail = `Για να περάσεις τον ${info.ahead.pilot} · χρόνος προς κατάρριψη ${fmtTime(info.ahead.time)}`;
    } else if (!info.ahead && validTime(info.cur.time)) {
      value = "P1";
      detail = `Κράτησε την κορυφή · βελτίωσε το PB σου (${fmtTime(info.cur.time)})`;
    } else detail = "Δεν υπάρχει διαθέσιμος συγκρίσιμος χρόνος.";
    if (info.behind && validTime(info.cur.time) && validTime(info.behind.time) && info.gapBehind >= 0) extra = `Σε κυνηγάει ο ${info.behind.pilot} · ${fmtGap(info.gapBehind)}`;
  } else {
    value = "FIRST LAP";
    detail = "Κατέγραψε τον πρώτο σου χρόνο στο τρέχον track.";
  }
  return `<section class="dr-next-target" aria-label="Επόμενος στόχος">
    <div class="rd-head">NEXT TARGET</div>
    <div class="dr-target-value mono">${esc(value)}</div>
    <div class="dr-target-detail">${esc(detail)}</div>
    ${extra ? `<div class="dr-target-extra">${esc(extra)}</div>` : ""}
  </section>`;
}

function renderQuestsBlock(pilot, d, raw) {
  const quests = pilotQuests(pilot, d, raw);
  if (!quests.length) return "";
  return `<div class="rd-block">
    <div class="rd-head"><span>RACE DIRECTOR · QUESTS</span><span>${quests.filter(q => q.done >= q.target).length}/${quests.length}</span></div>
    ${quests.map(q => {
      const pct = q.target > 0 ? Math.min(100, q.done / q.target * 100) : 0;
      const done = q.done >= q.target;
      return `<div class="quest${done ? " done" : ""}">
        <div class="quest-top"><b>${esc(q.label)}</b><span class="mono">${esc(q.note)}</span></div>
        <div class="quest-bar"><div class="quest-fill" style="width:${pct}%"></div></div>
      </div>`;
    }).join("")}
  </div>`;
}

function renderDigestBlock(pilot, d, raw) {
  const digest = weeklyDigest(pilot, d, raw);
  if (!digest) return "";
  return `<div class="rd-block" style="--radio-color:${RD_GENERAL_COLOR}">
    <div class="rd-head"><span>RACE DIRECTOR · WEEKLY DIGEST</span>${digest.title ? `<span style="color:${digest.title.color}">${esc(digest.title.label)}</span>` : ""}</div>
    <div class="rd-note">${esc(digest.text)}</div>
  </div>`;
}

function raceAwards(d) {
  const profiles = Object.values(d.profiles || {});
  const awards = [];
  if (d.potw) awards.push({ icon: "📈", label: "Pilot of the Week", pilot: d.potw.pilot, value: "−" + Number(d.potw.improvement_pct).toFixed(1) + "%" });
  const byBestImp = profiles.filter(p => p.bestImprovementPct > 0).sort((a, b) => b.bestImprovementPct - a.bestImprovementPct)[0];
  if (byBestImp) awards.push({ icon: "💥", label: "Most Improved", pilot: byBestImp.pilot, value: "−" + Number(byBestImp.bestImprovementPct).toFixed(1) + "%" });
  const byPbs = profiles.filter(p => (p.pbs || 0) > 0).sort((a, b) => (b.pbs || 0) - (a.pbs || 0))[0];
  if (byPbs) awards.push({ icon: "🔁", label: "PB Machine", pilot: byPbs.pilot, value: byPbs.pbs + " PBs" });
  const comebacks = profiles.map(p => {
    const weeks = (p.weeks || []).filter(Boolean);
    if (weeks.length < 2) return null;
    const prev = weeks[weeks.length - 2], last = weeks[weeks.length - 1];
    return { pilot: p.pilot, gain: prev.rank - last.rank };
  }).filter(x => x && x.gain > 0).sort((a, b) => b.gain - a.gain)[0];
  if (comebacks) awards.push({ icon: "↗", label: "Best Comeback", pilot: comebacks.pilot, value: "+" + comebacks.gain + " θέσεις" });
  const battle = (d.hotBattles || [])[0];
  if (battle) awards.push({ icon: "⚔️", label: "Closest Battle", pilot: battle.leader + " vs " + battle.chaser, value: "+" + Number(battle.gap).toFixed(3) + "s", pair: true });
  return awards.slice(0, 5);
}

function buildSpotlight(d, raw) {
  const box = $("#spotlight-list");
  if (!box) return;
  const awardsBox = $("#spotlight-awards");
  const norm = x => String(x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const currentTrack = norm(raw.current_track || d.currentTrack);
  const currentWeek = Number(raw.week_no ?? d.weekNo);
  const weekFeed = (d.feed || []).filter(r => currentTrack && norm(r.track) === currentTrack &&
    r.week != null && Number(r.week) === currentWeek);
  const items = [];
  // Live timing is reliable current-week evidence; it is not an official award.
  const grid = (d.currentLb || []).filter(r => Number.isFinite(Number(r.time)) && Number(r.time) > 0);
  if (grid.length) {
    const leader = [...grid].sort((a,b) => Number(a.time)-Number(b.time))[0];
    items.push({k:"CURRENT GRID LEADER",v:leader.pilot,s:`Ταχύτερος καταγεγραμμένος γύρος: ${fmtTime(leader.time)} · Week ${currentWeek}.`});
    items.push({k:"ON THE GRID",v:`${grid.length} ${grid.length === 1 ? "PILOT" : "PILOTS"}`,s:"Επιβεβαιωμένοι χρόνοι στο τρέχον εβδομαδιαίο leaderboard."});
  }
  const biggest = weekFeed.filter(r => Number(r.delta) > 0).sort((a,b) => Number(b.delta)-Number(a.delta))[0];
  if (biggest) items.push({k:"WEEKLY IMPROVEMENT",v:biggest.pilot,s:`Βελτίωση ${Number(biggest.delta).toFixed(3)}s στην τρέχουσα πίστα.`});
  const potw = d.potw && norm(d.potw.track) === currentTrack &&
    d.potw.week != null && Number(d.potw.week) === currentWeek ? d.potw : null;
  if (potw) items.unshift({k:"PILOT OF THE WEEK",v:potw.pilot,s:`Βελτίωση ${Number(potw.improvement_pct).toFixed(1)}% στο ${potw.track}.`});
  box.innerHTML = items.length ? items.slice(0,3).map(x => `
    <div class="spot-item"><div class="spot-k">${esc(x.k)}</div>
    <div class="spot-v nm" data-pilot="${esc(x.v)}">${esc(x.v)}</div>
    <div class="spot-s">${esc(x.s)}</div></div>`).join("")
    : `<div class="drh-weekly-empty">Αναμονή πρώτης καταγραφής στην τρέχουσα εβδομάδα.</div>`;
  if (awardsBox) { awardsBox.innerHTML = ""; awardsBox.hidden = true; }
}

function buildHallOfFame(d, raw) {
  const feat = $("#hof-featured");
  if (!feat) return;
  const meta = {
    most_points: { label: "CHAMPIONSHIP POINTS", unit: "POINTS", tone: "" },
    most_wins: { label: "MOST RACE WINS", unit: "RACE WINS", tone: "is-podium" },
    most_podiums: { label: "PODIUM FINISHES", unit: "PODIUMS", tone: "is-podium" },
    best_time_season: { label: "FASTEST LAP / SEASON", unit: "BEST LAP", tone: "" },
    most_pbs: { label: "PERSONAL BESTS", unit: "SEASON PBS", tone: "is-positive" },
    biggest_improvement: { label: "BIGGEST IMPROVEMENT", unit: "IMPROVEMENT", tone: "is-positive" }
  };
  const setT = (id, v) => { const el = $(id); if (el) el.textContent = v == null || v === "" ? "—" : String(v); };
  const official = raw?.hall_of_fame || d.hallOfFame;
  const classEntries = Array.isArray(official?.classes?.[d.cls]) ? official.classes[d.cls] : [];
  const overall = Array.isArray(official?.overall) ? official.overall : [];
  let entries = [
    ...classEntries.map(entry => ({ ...entry, scope: `CLASS ${String(d.cls || "—").toUpperCase()}` })),
    ...overall.map(entry => ({ ...entry, scope: "OVERALL" }))
  ].filter(entry => entry && meta[entry.key] && Array.isArray(entry.holders) && entry.holders.some(holder => holder?.callsign));
  let derivedFallback = false;

  // Backward-compatible snapshot fallback only when the export has no honor roll.
  // It is visibly labelled as derived and never mixed into an official honor roll.
  if (!entries.length) {
    const maxWins = Math.max(0, ...(d.standings || []).map(s => s.wins || 0));
    const winTied = maxWins > 0 ? (d.standings || []).filter(s => (s.wins || 0) === maxWins) : [];
    if (winTied.length) {
      entries = [{ key: "most_wins", scope: "DERIVED / CLASS", holders: winTied.map(s => ({ callsign: s.pilot, value: maxWins })) }];
      derivedFallback = true;
    } else if (d.seasonBest != null && Number.isFinite(Number(d.seasonBest))) {
      let sbPilot = null;
      outer: for (const w of d.weeks || []) {
        for (const r of w.results || []) {
          if (Number(r.time) === Number(d.seasonBest)) { sbPilot = r.pilot; break outer; }
        }
      }
      if (sbPilot) {
        entries = [{ key: "best_time_season", scope: "DERIVED / CLASS", holders: [{ callsign: sbPilot, value: Number(d.seasonBest) }] }];
        derivedFallback = true;
      }
    }
  }

  const season = official?.period?.season || raw?.season || d.season;
  setT("#hof-season", `SEASON ${season || "—"} / CLASS ${String(d.cls || "—").toUpperCase()}`);
  setT("#hof-honor-count", String(entries.length).padStart(2, "0"));
  // v11.19: το διπλό «06» — το ledger count γίνεται λεκτικό (όχι ίδιος αριθμός)
  const _lc = document.querySelector("#hof-ledger-count");
  if (_lc && /^\s*0?6\s*$/.test(_lc.textContent || "")) setT("#hof-ledger-count", "OFFICIAL HONOR ROLL");
  setT("#hof-period", official?.period?.weeks_completed == null ? `${d.roundsCompleted ?? d.weeks.length} ROUNDS` : `${String(official.period.weeks_completed).padStart(2, "0")} ROUNDS`);
  setT("#hof-export", String(raw?.generated_at || "").slice(0, 10) || "—");
  setT("#hof-source", derivedFallback
    ? `SOURCE: RACE DIRECTOR / DERIVED SEASON SNAPSHOT / ${entries.length} HONOR`
    : `SOURCE: RACE DIRECTOR / OFFICIAL HALL OF FAME / ${entries.length} HONORS`);

  const feature = $("#hof-feature");
  const ledger = $("#hof-ledger");
  if (!entries.length) {
    if (feature) feature.hidden = true;
    setT("#hof-ledger-count", "NO OFFICIAL HONORS");
    if (ledger) ledger.innerHTML = `<div class="hof-empty"><span class="mono">SEASON RECORD / STANDBY</span><b>HALL OF FAME AWAITS</b><p>Δεν υπάρχουν ακόμη επίσημες διακρίσεις στην τρέχουσα εξαγωγή.</p></div>`;
    return;
  }
  if (feature) feature.hidden = false;

  const sharedValue = entry => {
    const values = entry.holders.filter(holder => holder?.callsign).map(holder => holder.value);
    if (!values.length || values.some(value => value == null || Number.isNaN(Number(value)))) return null;
    return values.every(value => Number(value) === Number(values[0])) ? Number(values[0]) : null;
  };
  const metric = (entry, value = sharedValue(entry)) => {
    if (value == null) return { value: "—", unit: "VALUE PER HOLDER", suffix: "" };
    if (entry.key === "best_time_season") return { value: fmtTime(value), unit: "BEST LAP", suffix: "" };
    if (entry.key === "biggest_improvement") return { value: String(Number(value)), unit: "IMPROVEMENT", suffix: "%" };
    return { value: String(Number(value)).padStart(2, "0"), unit: meta[entry.key].unit, suffix: "" };
  };
  const holderNames = (entry, includeValues = false) => entry.holders.filter(holder => holder?.callsign).map(holder => {
    const value = includeValues ? metric(entry, Number(holder.value)) : null;
    return `<span><button class="nm" data-pilot="${esc(holder.callsign)}" type="button">${esc(String(holder.callsign).toUpperCase())}</button>${value ? ` <small class="mono">${esc(value.value)}${esc(value.suffix)}</small>` : ""}</span>`;
  }).join("");
  const trackDisplay = track => {
    const normalized = value => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const match = (d.weeks || []).find(week => normalized(week.track) === normalized(track));
    return match?.trackDisplay || match?.track || track || null;
  };
  const renderFeature = entry => {
    const box = $("#hof-winner");
    if (!box) return;
    const shared = sharedValue(entry);
    const m = metric(entry);
    const tied = entry.holders.filter(holder => holder?.callsign).length > 1;
    box.innerHTML = `<div class="hof-winner-top mono"><span>${esc(meta[entry.key].label)}</span><span>${tied ? "JOINT HOLDERS" : derivedFallback ? "DERIVED SEASON HONOR" : "OFFICIAL SEASON HONOR"}</span></div>
      <div class="hof-winner-main">
        <div class="hof-winner-identity">${avHtml(entry.holders[0].callsign)}<div class="hof-winner-names">${holderNames(entry, shared == null)}</div></div>
        <div class="hof-winner-score"><b>${esc(m.value)}${esc(m.suffix)}</b><span class="mono">${esc(m.unit)}</span></div>
      </div>
      <div class="hof-winner-foot mono"><span>HALL OF FAME / ${derivedFallback ? "DERIVED SNAPSHOT" : "OFFICIAL EXPORT"}</span><span>SEASON ${esc(season || "—")}</span></div>`;
    hydrateAvatars(box);
  };
  const renderSpeed = entry => {
    // Composite honor card: fastest lap merges into the featured card as a strip.
    if (feature) feature.classList.add("is-single");
    const box = $("#hof-winner");
    if (!box) return;
    const stale = box.querySelector(".hof-winner-speed");
    if (stale) stale.remove();
    if (!entry) return;
    const m = metric(entry);
    const tied = entry.holders.filter(holder => holder?.callsign).length > 1;
    const track = trackDisplay(entry.track);
    const strip = document.createElement("div");
    strip.className = "hof-winner-speed";
    strip.innerHTML = `<span class="mono">FASTEST LAP / SEASON / ${tied ? "JOINT HOLDERS" : derivedFallback ? "DERIVED RECORD" : "OFFICIAL RECORD"}</span>
      <div class="hof-winner-speed-main">${avHtml(entry.holders[0].callsign)}<div class="hof-winner-speed-id"><div class="hof-speed-name">${holderNames(entry, sharedValue(entry) == null)}</div>${track ? `<div class="hof-speed-track mono">${esc(track)}</div>` : ""}</div><b class="hof-winner-speed-value">${esc(m.value)}<small>${esc(m.suffix)}</small></b></div>`;
    box.append(strip);
    hydrateAvatars(strip);
  };
  let ledgerExpanded = false;
  const renderLedger = items => {
    if (!ledger) return;
    setT("#hof-ledger-count", items.length ? `${items.length} ADDITIONAL HONORS` : "NO ADDITIONAL HONORS");
    const visible = ledgerExpanded ? items : items.slice(0, 6);
    ledger.innerHTML = visible.map(entry => {
      const shared = sharedValue(entry);
      const m = metric(entry);
      const tied = entry.holders.filter(holder => holder?.callsign).length > 1;
      const holders = entry.holders.filter(holder => holder?.callsign).map(holder => {
        const individual = shared == null ? metric(entry, Number(holder.value)) : null;
        return `<div class="hof-holder">${avHtml(holder.callsign)}<button class="hof-holder-name nm" data-pilot="${esc(holder.callsign)}" type="button">${esc(String(holder.callsign).toUpperCase())}</button>${individual ? `<span class="hof-holder-value mono">${esc(individual.value)}${esc(individual.suffix)}</span>` : ""}</div>`;
      }).join("");
      return `<article class="hof-ledger-row ${esc(meta[entry.key].tone)}">
        <div class="hof-ledger-category"><span class="hof-ledger-scope mono">${esc(entry.scope)}</span><span class="hof-ledger-title">${esc(meta[entry.key].label)}</span></div>
        <div class="hof-holders">${holders}</div>
        <div class="hof-ledger-value"><b>${esc(m.value)}${esc(m.suffix)}</b><span class="mono">${tied ? "TIED / " : ""}${esc(m.unit)}</span></div>
      </article>`;
    }).join("");
    if (items.length > 6) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "hof-ledger-more";
      more.textContent = ledgerExpanded ? "VIEW LESS / COLLAPSE" : `VIEW ALL / ${items.length} HONORS`;
      more.addEventListener("click", () => { ledgerExpanded = !ledgerExpanded; renderLedger(items); });
      ledger.append(more);
    }
    hydrateAvatars(ledger);
  };

  // OPEN CANVAS: one honor roll. MOST RACE WINS is the first ledger row, not a separate hero block.
  const ordered = [...entries].sort((a, b) =>
    (a.key === "most_wins" ? 0 : 1) - (b.key === "most_wins" ? 0 : 1));
  renderLedger(ordered);
}

// ------------------------------------------------------------------ track reveal
function ytId(v) {
  if (typeof v !== "string") return null;
  const value = v.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    const id = host === "youtu.be" ? u.pathname.split("/")[1] :
      ["youtube.com","www.youtube.com","m.youtube.com","www.youtube-nocookie.com","youtube-nocookie.com"].includes(host) ? (u.pathname === "/watch" ? u.searchParams.get("v") : /^\/(embed|shorts)\//.test(u.pathname) ? u.pathname.split("/")[2] : null) : null;
    return typeof id === "string" && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}
function revealMatchesRound(rv, raw, d) {
  if (!rv || !raw || !d) return false;
  const key = v => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const round = rv.week_no ?? rv.week ?? rv.round_no ?? rv.round;
  const track = rv.track ?? rv.track_name;
  if (!track && round == null) return false;
  if (track && (!d.currentTrack || key(track) !== key(d.currentTrack))) return false;
  if (round != null && numeric(round) !== numeric(d.weekNo)) return false;
  if (rv.season != null && numeric(rv.season) !== numeric(raw.season)) return false;
  return true;
}
function revealVideoId(raw,d,editorial = {}) {
  const videoKey = `${Number(raw.season)}:${Number(d.weekNo)}:${String(d.currentTrack || "").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  return [raw.track_reveal, d.trackReveal, raw.trackReveal].filter(rv => revealMatchesRound(rv,raw,d))
    .map(rv => [rv.youtube_id,rv.youtube_url,rv.youtube,rv.url].map(ytId).find(Boolean)).find(Boolean) || ytId(editorial[videoKey]);
}
// Track reveal πλέον ζει στο sidebar (κάτω από το countdown) — πάντα ορατό,
// με placeholder όσο το bot δεν έχει στείλει youtube id.
function buildReveal(raw, d) {
  const box = $("#reveal-body");
  if (!box) return;
  // Editorial video mapping is configuration, not a hardcoded exception in UI logic.
  // An explicit video in the bot feed always takes precedence.
  const editorial = window.DRH_SITE_CONFIG?.trackVideos || {};
  const id = revealVideoId(raw,d,editorial);
  // file:// pages have no usable HTTP referrer; YouTube often rejects their
  // embedded player (Error 153). Keep the official video reachable instead.
  const localPreview = window.location.protocol === "file:";
  if (id && !localPreview) {
    if (box.dataset.videoId !== id || !box.querySelector("iframe")) box.innerHTML = `<div class="reveal-vid"><iframe src="https://www.youtube-nocookie.com/embed/${esc(id)}" title="Track reveal" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
  } else if (id) {
    box.innerHTML = `<div class="vid-placeholder drh-video-pending"><span class="vp-play">▶</span><strong>TRACK REVEAL VIDEO</strong><span>Η τοπική προεπισκόπηση (file://) δεν παρέχει HTTP referrer στο YouTube. Άνοιξε το επίσημο βίντεο με το WATCH TRACK REVEAL ή χρησιμοποίησε HTTP preview.</span></div>`;
  } else {
    box.innerHTML = `<div class="vid-placeholder drh-video-pending"><span class="vp-play">▶</span><strong>TRACK VIDEO · STANDBY</strong><span>Δεν υπάρχει ακόμη επαληθευμένο βίντεο για τον ενεργό γύρο.</span></div>`;
  }
  box.dataset.videoId = id || "";
  const revealCard = box.closest(".reveal-card");
  if (revealCard) revealCard.classList.toggle("reveal-awaiting-video", !id);
  // WATCH TRACK REVEAL: ενεργό μόνο όταν υπάρχει πραγματικό video
  const btn = $("#rc-btn");
  if (btn) {
    const url = id ? "https://www.youtube.com/watch?v=" + id : null;
    if (url) { btn.href = url; btn.target = "_blank"; btn.rel = "noopener"; btn.classList.remove("off"); btn.removeAttribute("aria-disabled"); btn.removeAttribute("tabindex"); }
    else { btn.removeAttribute("href"); btn.removeAttribute("target"); btn.classList.add("off"); btn.setAttribute("aria-disabled","true"); btn.tabIndex = -1; }
  }
  // The current Track Reveal broadcast is rendered once by renderInlineRaceRadio,
  // immediately below the WATCH TRACK REVEAL button.

}

// ------------------------------------------------------------------ RD radio + close rivalries
// RD: το τελευταίο μήνυμα ως broadcast strip στο hero · Rivalries: στατιστικές μάχες
// (ΟΧΙ official duels) με μεγάλα τετράγωνα avatars στο Community Paddock.
function fmtRdDate(iso) {
  const dt = parseTs(iso);
  if (isNaN(dt)) return String(iso || "");
  const d2 = dt.toLocaleDateString("el-GR", { day: "numeric", month: "short" });
  const hm = dt.toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${d2} · ${hm}`;
}

// RD helpers (v2.1 structured messages, v1 fallback)
// §11.3 data truth: κανονικοποίηση χρόνων ΜΕΣΑ στο RD κείμενο (π.χ. 101.328s → 1:41.328)
const rdNormTimes = (str) => String(str || "").replace(/\b(\d{2,3})\.(\d{3})s?\b/g, (m, sec, ms) => {
  const n = Number(sec);
  if (!Number.isFinite(n) || n < 60) return m;
  const mm = Math.floor(n / 60), ss = n % 60;
  return mm + ":" + String(ss).padStart(2, "0") + "." + ms;
});
const rdClean = (t) => rdNormTimes(String(t || "").replace(/\*\*/g, "").replace(/[ \t]+\n/g, "\n").trim());
const RD_CAT_LABELS = {
  timing: "TIMING RADIO", track_reveal: "TRACK REVEAL", rivalries: "RIVAL WATCH",
  duels: "OFFICIAL DUELS", championship: "CHAMPIONSHIP", community: "COMMUNITY", general: "RACE DIRECTOR"
};
function rdLabel(m, fallback) {
  if (m && m.event_type && m.event_type !== "unknown") return String(m.event_type).replace(/_/g, " ");
  return (m && RD_CAT_LABELS[m.category]) || fallback || "RACE DIRECTOR";
}

function buildHeroRadio(raw, d) {
  // RD radio στο hero: προτεραιότητα breaking/high (v2 priority), αλλιώς το τελευταίο μήνυμα
  const radio = $("#hero-radio");
  if (radio) {
    // Hero is a short broadcast, never a standings dump or a weekly recap.
    // Route only explicitly categorized events; legacy unknown/general stays out.
    const heroEvents = new Set(["NEW_TOP", "PERSONAL"]);
    const heroCats = new Set(["timing"]);
    const heroSource = [...(d.rd?.messages || [])];
    // Only the active site_data.json may provide official broadcasts.
    // Never resurrect an older embedded snapshot after the live feed advances.
    const heroCandidates = heroSource.filter(x => {
      const cat = String(x.category || "").toLowerCase();
      const event = String(x.event_type || "").toUpperCase();
      const content = rdClean(x.text);
      if (!heroCats.has(cat) || !heroEvents.has(event)) return false;
      if (!content || content.length > 220 || content.split("\n").length > 3) return false;
      if (/βαθμολογ[ίι]α σεζ[όο]ν|ανασκ[όο]πηση εβδομ[άα]δας|weekly (?:standings|recap)/i.test(content)) return false;
      if (!rdMatchesCurrentWeek(x, raw)) return false;
      return true;
    });
    // Priority first, then latest timestamp. If no suitable message exists, hide the radio.
    const priorityRank = {breaking:3,high:2,normal:1,low:0};
    heroCandidates.sort((a,b) => (priorityRank[String(b.priority||"normal").toLowerCase()]??1) - (priorityRank[String(a.priority||"normal").toLowerCase()]??1) || parseTs(b.created_at||b.date).getTime()-parseTs(a.created_at||a.date).getTime());
    // Strict Hero whitelist: no generic fallback (season tables, weekly recaps,
    // standings dumps and long bot messages belong outside the Hero).
    const m = heroCandidates[0] || null;
    window.__drhHeroMessage = m;
    // §5.3: το hero RD παίρνει το χρώμα της κατηγορίας του
    {
      const heroCat = String((m && m.category) || "timing").toLowerCase();
      const heroPalette = { timing: "#22d3ee", championship: "#facc15", track_reveal: "#e879f9", duels: "#facc15", rivalries: "#fb923c", community: "#34d399", general: "#a78bfa" };
      radio.style.setProperty("--radio-color", heroPalette[heroCat] || "#22d3ee");
      const rdBlockEl = radio.querySelector(".rd-block");
      if (rdBlockEl) rdBlockEl.style.setProperty("--radio-color", heroPalette[heroCat] || "#22d3ee");
    }
    if (m) {
      $("#hr-cat").textContent = rdLabel(m, "TIMING RADIO");
      $("#hr-date").textContent = fmtRdDate(m.created_at || m.date);
      const trk = m.track || d.trackDisplay || d.currentTrack;
      const trkEl = $("#hr-track");
      if (trk) { trkEl.textContent = `[${String(m.class || d.cls || "").toUpperCase()}] «${trk}»`; trkEl.style.display = ""; }
      else if (trkEl) trkEl.style.display = "none";
      // v1 μηνύματα επαναλαμβάνουν το «[class] «track»» prefix στο σώμα — το δείχνουμε μόνο στο track line
      $("#hr-text").textContent = rdClean(m.text).replace(/^\[[^\]]*\]\s*«[^»]*»\s*\n?/, "");
      radio.style.display = "";
    } else {
      // No suitable current transmission exists in the active feed.
      $("#hr-cat").textContent = "TIMING RADIO";
      $("#hr-date").textContent = "";
      $("#hr-track").style.display = "none";
      $("#hr-text").textContent = "";
      radio.style.display = "none";
    }
    // Keep the timing card in its fixed right-hand column when radio is absent.
    const heroBottom = radio.closest('.hero-bottom');
    if (heroBottom) heroBottom.classList.toggle('hero-no-radio', !m);
  }
}

function verifiedRivalries(raw,d) {
    const normalizeTrack = x => String(x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const currentTrack = normalizeTrack(raw.current_track || d.currentTrack);
    const currentWeek = Number(raw.week_no ?? d.weekNo);
    const currentPilots = new Set((d.currentLb || []).filter(x => Number.isFinite(Number(x.time)) && Number(x.time) > 0).map(x => String(x.pilot || x.callsign || "").toLowerCase()));
    // Verify each bot-reported rivalry against the same current leaderboard snapshot.
    // A matching pair alone is insufficient: stale gaps must never be displayed.
    const currentTimes = new Map();
    for (const entry of d.currentLb || []) {
      const pilot = String(entry.pilot || entry.callsign || "").trim().toLowerCase();
      const time = Number(entry.time);
      if (!pilot || !Number.isFinite(time) || time <= 0) continue;
      // Duplicate names with conflicting times are ambiguous; fail closed.
      if (currentTimes.has(pilot) && Math.abs(currentTimes.get(pilot) - time) > 0.0005) {
        currentTimes.set(pilot, NaN);
      } else if (!currentTimes.has(pilot)) currentTimes.set(pilot, time);
    }
    let hb = Array.isArray(raw.hot_battles) ? raw.hot_battles.map(h => ({...h})) : [];
    hb = hb.filter(h => {
      // Bot marks a rivalry as opened when the watched gap has opened up.
      // Only show bot-monitored pairs; never invent a local gap threshold.
      if (h.class && h.class !== d.cls) return false;
      // Gateway battles can omit week/track; verify against current live times below instead.
      if (h.week != null && Number(h.week) !== currentWeek) return false;
      if (h.track && (!currentTrack || normalizeTrack(h.track) !== currentTrack)) return false;
      const leader = String(h.leader || "").trim().toLowerCase();
      const chaser = String(h.chaser || "").trim().toLowerCase();
      if (!leader || !chaser || leader === chaser || !currentPilots.has(leader) || !currentPilots.has(chaser)) return false;
      const leaderTime = currentTimes.get(leader);
      const chaserTime = currentTimes.get(chaser);
      if (h.opened === true) {
        // Opened battle: the stored gap is historical (was_gap), so the strict
        // live-gap verification does not apply. The card renders faded with an
        // «ΑΝΟΙΞΕ» tag and the current gap re-derived from live times.
        const was = numeric(h.was_gap ?? h.gap);
        if (!Number.isFinite(was) || was < 0) return false;
        h.wasGap = Math.max(0, was);
        // Roles may have flipped since the battle opened; a negative gap is not a valid display.
        h.verifiedGap = Number.isFinite(leaderTime) && Number.isFinite(chaserTime) && chaserTime >= leaderTime
          ? chaserTime - leaderTime : null;
        return true;
      }
      const reportedGap = numeric(h.gap);
      if (!Number.isFinite(leaderTime) || !Number.isFinite(chaserTime) ||
          !Number.isFinite(reportedGap) || reportedGap < 0) return false;
      const actualGap = chaserTime - leaderTime;
      // Millisecond timing precision; allow 2ms for independently rounded exports.
      if (actualGap < 0 || Math.abs(actualGap - reportedGap) > 0.002) return false;
      h.verifiedGap = Math.max(0, actualGap);
      return true;
    });
    // Active battles first, opened (faded) ones after — bot order is kept within each group.
    hb.sort((a, b) => (a.opened === true) - (b.opened === true));
    return hb;

}
function buildSidebar(raw, d) {
  const rivEl = $("#rivalries");
  if (rivEl) {
    // Never carry previous-week statistical pairings into a newly announced track.
    // Both the source week/track and actual current-week timing must agree.
    const normalizeTrack = x => String(x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const currentTrack = normalizeTrack(raw.current_track || d.currentTrack);
    const currentWeek = Number(raw.week_no ?? d.weekNo);
    let hb = verifiedRivalries(raw,d).slice(0,3);
    // V76: No verified current-week rivalries: remove the empty column,
    // allowing the genuine weekly Breakthrough content to use the full row.
    const paddockPair = rivEl.closest('.drh-paddock-pair');
    if (paddockPair) paddockPair.classList.toggle('paddock-solo', hb.length === 0);
    // RD rivalries note (TEASER / DUEL_SUGGEST) πάνω από τις κάρτες
    const candidateNote = d.rd.byCat["rivalries"] || null;
    const note = candidateNote && hb.length &&
      (candidateNote.week != null ? Number(candidateNote.week) === currentWeek : false) &&
      (!candidateNote.track || normalizeTrack(candidateNote.track) === currentTrack)
      ? candidateNote : null;
    const noteHtml = note
      ? `<div class="rd-note rd-note--full-row"><span class="rdn-tag">RACE DIRECTOR / ${esc(rdLabel(note, "RIVAL WATCH"))}</span>${esc(rdClean(note.text))}</div>`
      : "";
    if (hb.length) {
      // Formula B: verified current leaderboard times, not official duel times.
      const times = new Map();
      for (const entry of d.currentLb || []) {
        const key = String(entry.pilot || entry.callsign || "").trim().toLowerCase();
        const value = lapNumber(entry.time);
        if (!key || !Number.isFinite(value)) continue;
        if (times.has(key) && Math.abs(times.get(key) - value) > 0.0005) times.set(key, NaN);
        else if (!times.has(key)) times.set(key, value);
      }
      const time = (pilot, side) => `<div class="riv-b-time riv-b-time-${side}"><span class="riv-b-label">TIME</span><span class="riv-b-value">${fmtTime(times.get(String(pilot).trim().toLowerCase()))}</span></div>`;
      const identity = (pilot, side, role) => `<div class="riv-side riv-b-${side}">${avHtml(pilot)}<button type="button" class="nm" data-pilot="${esc(pilot)}">${esc(pilot)}</button><span class="riv-tag">${role}</span></div>`;
      rivEl.innerHTML = hb.map(h => {
        const opened = h.opened === true;
        const gap = h.verifiedGap != null ? fmtGap(h.verifiedGap) : "—";
        return `<div class="riv-card drh-riv-b${opened ? " is-opened" : ""}${gap.length > 7 ? " riv-b-long-gap" : ""}">
          ${time(h.leader, "a")}${identity(h.leader, "a", opened ? "ΑΡΧΙΚΑ ΜΠΡΟΣΤΑ" : "ΚΡΑΤΑΕΙ")}
          <div class="riv-mid"><span class="riv-b-label">GAP</span><span class="riv-gap">${gap}</span></div>
          ${identity(h.chaser, "b", opened ? "ΑΡΧΙΚΑ ΠΙΣΩ" : "ΚΥΝΗΓΑΕΙ")}${time(h.chaser, "b")}
          ${opened || h.days ? `<div class="riv-b-meta">${opened ? `<span class="riv-opened-tag">ΑΝΟΙΞΕ · ήταν ${fmtGap(h.wasGap)}</span>` : `<span class="riv-days">${esc(h.days)}Η ΗΜΕΡΑ</span>`}</div>` : ""}
        </div>`;
      }).join("");
      hydrateAvatars(rivEl);
    } else {
      rivEl.innerHTML = `<div class="dr-empty" style="padding:20px 6px">Καμία ενεργή μάχη αυτή την εβδομάδα.</div>`;
    }
  }
}



// ------------------------------------------------------------------ duels
function duelWinner(p) {
  const ta = Number.isFinite(lapNumber(p.best_time_a)) ? lapNumber(p.best_time_a) : null, tb = Number.isFinite(lapNumber(p.best_time_b)) ? lapNumber(p.best_time_b) : null;
  if (ta == null && tb == null) return null;
  if (ta == null) return p.pilot_b;
  if (tb == null) return p.pilot_a;
  return Math.round(Number(ta)*1000) === Math.round(Number(tb)*1000) ? null : Number(ta) < Number(tb) ? p.pilot_a : p.pilot_b;
}

let duelsExpanded = false;
let resolvedDuelsExpanded = false;
function duelRound(p) {
  // A completed duel must carry official round provenance. Never infer it from its position.
  for (const value of [p.week, p.week_no, p.round, p.round_no]) {
    if (value != null && String(value).trim() !== "" && Number.isInteger(Number(value)) && Number(value) > 0) return Number(value);
  }
  const track = String(p.track || p.track_name || "");
  const match = track.match(/sim[\s_-]*rush[\s_-]*week[\s_-]*(\d+)/i);
  return match ? Number(match[1]) : null;
}
function buildDuels(raw, d) {
  const box = $("#duels");
  // δύο σχήματα: παλιό array [...] ή νέο {active:[...], recent_resolved:[...]}
  const du = raw.duels;
  const all = Array.isArray(du) ? du : [
    ...(Array.isArray(du?.active) ? du.active : []),
    ...(Array.isArray(du?.recent_resolved) ? du.recent_resolved.map(p => ({ ...p, resolved: true })) : [])
  ];
  const active = all.filter(p => p.status ? p.status === "active" : !p.resolved);
  const currentWeek = Number(raw.week_no ?? d.weekNo);
  const resolved = all.filter(p => {
    if (!(p.status ? ["resolved", "completed", "finished"].includes(String(p.status).toLowerCase()) : !!p.resolved)) return false;
    const week = duelRound(p);
    return Number.isInteger(currentWeek) && currentWeek > 0 && week !== null && week === currentWeek;
  }).slice().reverse(); // Μόνο επίσημα ολοκληρωμένα της ΤΡΕΧΟΥΣΑΣ εβδομάδας — με νέα εβδομάδα καθαρίζουν
  const count = $("#duels-count");
  if (count) {
    count.textContent = active.length + " LIVE";
    count.style.background = active.length ? "rgba(239,68,68,.12)" : "rgba(251,146,60,.12)";
    count.style.color = active.length ? "var(--red)" : "var(--orange)";
  }

  // RD duels note (OFFICIAL_DUEL ανακοίνωση) πάνω από τη λίστα
  const dNote = null; // V37: official announcements are rendered only in the contextual radio above the cards
  let html = dNote
    ? `<div class="rd-note"><span class="rdn-tag">RACE DIRECTOR / ${esc(rdLabel(dNote, "OFFICIAL DUELS"))}</span>${esc(rdClean(dNote.text))}</div>`
    : "";

  // ΜΟΝΟ official, RD-confirmed duels — οι στατιστικές μάχες ζουν στο Community Paddock (Close Rivalries)
  const actShow = duelsExpanded ? active : active.slice(0, 3);
  if (active.length) {
    html += `<div class="duel-sep">⚡ ΕΝΕΡΓΑ</div>`;
    html += actShow.map(p => {
      const ta = lapNumber(p.best_time_a), tb = lapNumber(p.best_time_b);
      const hasA = Number.isFinite(ta), hasB = Number.isFinite(tb);
      const gapMs = hasA && hasB ? Math.abs(Math.round(ta * 1000) - Math.round(tb * 1000)) : null;
      const metric = gapMs === null ? "VS" : fmtGap(gapMs / 1000);
      let dl = "";
      const deadline = p.deadline ? parseTs(p.deadline) : null;
      if (deadline && Number.isFinite(deadline.getTime())) {
        const hrs = (deadline.getTime() - Date.now()) / 36e5;
        const label = hrs < 0 ? "Η ΠΡΟΘΕΣΜΙΑ ΠΕΡΑΣΕ" : hrs < 24
          ? `ΛΗΓΕΙ ΣΕ ${Math.max(1, Math.ceil(hrs))}H`
          : "ΛΗΓΕΙ " + deadline.toLocaleDateString("el-GR", { day: "numeric", month: "short" });
        dl = `<time class="duel-b-deadline" datetime="${esc(deadline.toISOString())}">${esc(label)}</time>`;
      }
      const identity = (pilot, side) => `<div class="duel-b-pilot duel-b-${side}">
        ${avHtml(pilot)}
        <button type="button" class="nm duel-b-name" data-pilot="${esc(pilot)}">${esc(pilot)}</button>
      </div>`;
      const time = (value, valid, side, pilot) => `<div class="duel-b-time duel-b-time-${side}" aria-label="Χρόνος ${esc(pilot)}">
        <span class="duel-b-label">TIME</span>
        <span class="duel-b-value">${valid ? fmtTime(value) : "—"}</span>
        ${valid ? "" : '<span class="duel-b-missing">Δεν έχει ξαναπετάξει</span>'}
      </div>`;
      return `
      <div class="duel drh-duel-b${gapMs !== null ? " duel-b-has-gap" : ""}${metric.length > 7 ? " duel-b-long-gap" : ""}">
        ${identity(p.pilot_a, "a")}
        ${time(ta, hasA, "a", p.pilot_a)}
        <div class="duel-b-focal">
          <span class="duel-b-label">${gapMs === null ? "DUEL" : "GAP"}</span>
          <span class="duel-b-metric">${esc(metric)}</span>
        </div>
        ${identity(p.pilot_b, "b")}
        ${time(tb, hasB, "b", p.pilot_b)}
        <div class="duel-b-meta">${p.track ? `<span>${esc(p.track)}</span>` : ""}${dl}</div>
      </div>`;
    }).join("");
  }

  const resShow = resolvedDuelsExpanded ? resolved : resolved.slice(0, 3);
  if (resolved.length) {
    html += `<div class="duel-sep">🏁 ΟΛΟΚΛΗΡΩΜΕΝΑ</div>`;
    html += resShow.map(p => {
      const w = p.winner || duelWinner(p);
      const ta = lapNumber(p.best_time_a), tb = lapNumber(p.best_time_b);
      const hasA = Number.isFinite(ta), hasB = Number.isFinite(tb);
      const gapMs = hasA && hasB ? Math.abs(Math.round(ta * 1000) - Math.round(tb * 1000)) : null;
      const metric = gapMs === null ? "—" : fmtGap(gapMs / 1000);
      const walkover = w && (!hasA || !hasB);
      const identity = (pilot, side) => `<div class="duel-b-pilot duel-b-${side}">
        ${avHtml(pilot)}
        <button type="button" class="nm duel-b-name${w === pilot ? " is-winner" : ""}" data-pilot="${esc(pilot)}">${esc(pilot)}</button>
      </div>`;
      const time = (value, valid, side, pilot) => `<div class="duel-b-time duel-b-time-${side}" aria-label="Χρόνος ${esc(pilot)}">
        <span class="duel-b-label">TIME</span><span class="duel-b-value">${valid ? fmtTime(value) : "—"}</span>
        ${valid ? "" : '<span class="duel-b-missing">Δεν ξαναπέταξε</span>'}
      </div>`;
      return `<div class="duel done drh-duel-b${gapMs !== null ? " duel-b-has-gap" : ""}${metric.length > 7 ? " duel-b-long-gap" : ""}">
        ${identity(p.pilot_a, "a")}${time(ta, hasA, "a", p.pilot_a)}
        <div class="duel-b-focal"><span class="duel-b-label">${gapMs === null ? "RESULT" : "GAP"}</span><span class="duel-b-metric">${esc(metric)}</span></div>
        ${identity(p.pilot_b, "b")}${time(tb, hasB, "b", p.pilot_b)}
        <div class="duel-b-meta">${p.track ? `<span>${esc(p.track)}</span>` : ""}<span>${w ? "🏆 " + esc(w) + (walkover ? " · δεν ξαναπέταξε ο άλλος" : "") : (!hasA && !hasB ? "χωρίς πτήση — άκυρο" : "άκυρο")}</span></div>
      </div>`;
    }).join("");
  }


  if (active.length > 3) html += `<button class="show-more" id="duels-more" style="display:block">${duelsExpanded ? "ΛΙΓΟΤΕΡΑ ΕΝΕΡΓΑ ▴" : `ΔΕΣ ΟΛΑ ΤΑ ΕΝΕΡΓΑ (+${active.length - 3}) ▾`}</button>`;
  if (resolved.length > 3) html += `<button class="show-more" id="duels-resolved-more" style="display:block">${resolvedDuelsExpanded ? "SHOW LESS ▴" : `ΔΕΣ ΟΛΑ ΤΑ COMPLETED DUELS (+${resolved.length - 3}) ▾`}</button>`;

  box.innerHTML = html;
  const activeBox = $("#duels-active"), resolvedBox = $("#duels-resolved");
  if (activeBox && resolvedBox) {
    const entries = Array.from(box.children);
    let target = activeBox;
    activeBox.innerHTML = ""; resolvedBox.innerHTML = "";
    entries.forEach(el => {
      if (el.classList.contains("duel-sep")) {
        target = el.textContent.includes("ΟΛΟΚΛΗΡΩΜΕΝΑ") ? resolvedBox : activeBox;
      } else if (el.classList.contains("duel")) {
        target.appendChild(el);
      } else if (el.classList.contains("rd-note")) {
        activeBox.appendChild(el);
      } else if (el.id === "duels-more") {
        activeBox.appendChild(el);
      } else if (el.id === "duels-resolved-more") {
        resolvedBox.appendChild(el);
      }
    });
    if (!active.length) activeBox.insertAdjacentHTML("beforeend", '<div class="dr-empty dr-empty--duel"><span class="dr-empty-mark" aria-hidden="true">VS</span><span class="dr-empty-kicker mono">DUEL CONTROL / STANDBY</span><b>NO ACTIVE DUELS</b><p>Δεν υπάρχουν ενεργά επίσημα duels αυτή τη στιγμή.</p><span class="dr-empty-note mono">AWAITING RACE DIRECTOR CONFIRMATION</span></div>');
    if (!resolved.length) resolvedBox.insertAdjacentHTML("beforeend", '<div class="dr-empty dr-empty--duel dr-empty--archive"><span class="dr-empty-kicker mono">CURRENT WEEK / OFFICIAL ARCHIVE</span><b>NO COMPLETED DUELS</b><p>Δεν υπάρχουν καταγεγραμμένα ολοκληρωμένα duels για την τρέχουσα εβδομάδα.</p><span class="dr-empty-note mono">RESULTS APPEAR AFTER OFFICIAL COMPLETION</span></div>');
    // §4 COMPLETED DUELS = conditional: κρύβεται τελείως όταν δεν υπάρχουν ολοκληρωμένα.
    const resolvedCard = resolvedBox.closest(".drh-official-resolved");
    if (resolvedCard) resolvedCard.hidden = resolved.length === 0;
  }
  hydrateAvatars(activeBox || box);
  if (resolvedBox) hydrateAvatars(resolvedBox);
  const dm = $("#duels-more");
  if (dm) dm.addEventListener("click", () => { duelsExpanded = !duelsExpanded; buildDuels(raw, d); });
  const rm = $("#duels-resolved-more");
  if (rm) rm.addEventListener("click", () => { resolvedDuelsExpanded = !resolvedDuelsExpanded; buildDuels(raw, d); });
}

// ------------------------------------------------------------------ archive (week viewer, VRL-style)
let arcManualKey = null;
let arcScope = null;
let arcWeekIdx = -1;  // index στο d.weeks (χρονολογικά) — default: τελευταία ολοκληρωμένη
let arcExpanded = false;  // 6 πρώτοι ορατοί, οι υπόλοιποι με κουμπί expand
let arcQuery = "";
function buildArchive(d, raw) {
  const sel = $("#arc-week"), rowsBox = $("#arc-rows");
  if (!sel || !rowsBox) return;
  // §7 ARCHIVE: ο week selector μπαίνει μέσα στο ARCHIVE INDEX rail (είναι πραγματικά index).
  const selWrap = document.querySelector("#archive .arc-select-wrap");
  const arcIndex = document.querySelector("#archive .arc-index");
  if (selWrap && arcIndex && selWrap.parentElement !== arcIndex) arcIndex.appendChild(selWrap);
  const weeks = d.weeks || [];
  const setT = (id, v) => { const el = $(id); if (el) el.textContent = v == null || v === "" ? "—" : String(v); };
  setT("#arc-season", `SEASON ${raw?.season || d.season || "—"} / CLASS ${String(d.cls || "—").toUpperCase()}`);
  setT("#arc-count", weeks.length);
  if (!weeks.length) {
    sel.innerHTML = "";
    sel.disabled = true;
    setT("#arc-results-count", "NO COMPLETED ROUNDS");
    setT("#arc-round", "ROUND —");
    setT("#arc-date", "—");
    setT("#arc-track", "—");
    setT("#arc-best", "—");
    setT("#arc-grid", "—");
    const recsWrap = $("#arc-recs-wrap");
    if (recsWrap) recsWrap.hidden = true;
    const head = $(".arc-table-head");
    if (head) head.hidden = true;
    rowsBox.innerHTML = `<div class="arc-empty"><span class="mono">SEASON RECORD / STANDBY</span><b>NO COMPLETED ROUNDS</b><p>Δεν υπάρχει ακόμη ολοκληρωμένο track σε αυτή την κατηγορία.</p></div>`;
    return;
  }
  const scope = `${raw?.season || d.season || ""}|${d.cls || ""}`;
  const weekKey = w => `${w.week ?? w.n ?? ""}|${w.track}|${w.date || ""}`;
  if (arcScope !== scope) { arcScope = scope; arcManualKey = null; arcExpanded = false; }
  const previousIndex = arcWeekIdx;
  const manualIndex = arcManualKey === null ? -1 : weeks.findIndex(w => weekKey(w) === arcManualKey);
  arcWeekIdx = manualIndex >= 0 ? manualIndex : weeks.length - 1;
  if (manualIndex < 0) arcManualKey = null;
  if (previousIndex !== arcWeekIdx) arcExpanded = false;
  const key = weeks.map(w => w.label + "|" + w.track).join(";;");
  if (sel._weeksKey !== key) {
    sel._weeksKey = key;
    sel.innerHTML = weeks.map((w, i) => `<option value="${i}">${esc(w.trackDisplay || w.track)} · ${esc(String(w.date || "").slice(0, 10))}</option>`).join("");
  }
  sel.value = String(arcWeekIdx);
  sel.disabled = false;
  sel.onchange = () => { arcWeekIdx = +sel.value; arcManualKey = weekKey(weeks[arcWeekIdx]); arcExpanded = false; renderArchiveWeek(d, raw); };
  renderArchiveWeek(d, raw);
}

function renderArchiveWeek(d, raw) {
  const w = (d.weeks || [])[arcWeekIdx];
  const rowsBox = $("#arc-rows");
  if (!w || !rowsBox) return;
  const setT = (id, v) => { const el = $(id); if (el) el.textContent = v == null || v === "" ? "—" : String(v); };
  const date = String(w.date || "").slice(0, 10);
  setT("#arc-round", `ROUND ${String(w.week ?? w.n ?? "—").padStart(2, "0")}`);
  setT("#arc-date", date || "—");
  const dateEl = $("#arc-date");
  if (dateEl) { if (date) dateEl.dateTime = date; else dateEl.removeAttribute("datetime"); }
  setT("#arc-track", w.trackDisplay || w.track || "—");
  setT("#arc-best", fmtTime(w.best));
  setT("#arc-grid", w.pilots == null ? "—" : `${w.pilots} PILOTS`);
  const recsWrap = $("#arc-recs-wrap");
  if (recsWrap) {
    recsWrap.hidden = w.records == null;
    if (w.records != null) setT("#arc-recs", w.records);
  }
  const list = Array.isArray(w.results) ? w.results : [];
  const badges = new Map();
  const addBadge = (pilot, label, value, official = false) => {
    const key = String(pilot || "").trim().toLowerCase();
    if (!key) return;
    if (!badges.has(key)) badges.set(key, []);
    const arr = badges.get(key);
    if (!arr.some(b => b.label === label && b.value === value)) arr.push({ label, value, official });
  };
  const ranked = list.filter(r => Number.isFinite(Number(r.time)) && Number(r.time) > 0)
    .slice().sort((a, b) => Number(a.time) - Number(b.time));
  if (ranked.length) addBadge(ranked[0].pilot, "RACE WINNER", fmtTime(ranked[0].time));
  let closest = null;
  for (let i = 1; i < ranked.length; i++) {
    const gap = Number(ranked[i].time) - Number(ranked[i - 1].time);
    if (gap >= 0 && (!closest || gap < closest.gap)) closest = { a: ranked[i - 1], b: ranked[i], gap };
  }
  if (closest) {
    const gap = fmtGap(closest.gap);
    addBadge(closest.a.pilot, "CLOSEST BATTLE", gap);
    addBadge(closest.b.pilot, "CLOSEST BATTLE", gap);
  }
  const prior = (d.weeks || [])[arcWeekIdx - 1];
  if (prior && Array.isArray(prior.results)) {
    const oldRanks = new Map(prior.results.map(r => [String(r.pilot).toLowerCase(), Number(r.rank)]));
    const gains = list.map(r => ({
      pilot: r.pilot,
      gain: oldRanks.has(String(r.pilot).toLowerCase()) ? oldRanks.get(String(r.pilot).toLowerCase()) - Number(r.rank) : 0
    })).filter(r => r.gain > 0).sort((a, b) => b.gain - a.gain);
    if (gains.length) addBadge(gains[0].pilot, "BIGGEST RANK CLIMB", "+" + gains[0].gain + " POS");
  }
  const normTrack = x => String(x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const archivedAwards = [
    ...(Array.isArray(raw?.race_director_awards) ? raw.race_director_awards : []),
    ...(Array.isArray(raw?.weekly_awards) ? raw.weekly_awards : []),
    ...(Array.isArray(w.awards) ? w.awards : []),
    ...(Array.isArray(w.race_director_awards) ? w.race_director_awards : [])
  ];
  archivedAwards.forEach(a => {
    if (!a || typeof a !== "object" || (a.week ?? a.week_no) == null || w.week == null || Number(a.week ?? a.week_no) !== Number(w.week)) return;
    if (!a.track || normTrack(a.track) !== normTrack(w.track)) return;
    if (a.class && a.class !== d.cls) return;
    if (a.season != null && w.season != null && Number(a.season) !== Number(w.season)) return;
    if (!a.label && !a.title) return;
    addBadge(a.pilot || a.recipient, String(a.label || a.title).toUpperCase(), a.value == null ? "" : String(a.value), true);
  });
  setT("#arc-results-count", list.length ? `${list.length} CLASSIFIED` : "NO RESULTS");
  const head = $(".arc-table-head");
  if (head) head.hidden = !list.length;
  const arcShowN = arcExpanded ? 999 : 6;
  rowsBox.innerHTML = list.length ? list.slice(0, arcShowN).map(r => {
    const pilotBadges = badges.get(String(r.pilot || "").toLowerCase()) || [];
    const badgeHtml = pilotBadges.map(b =>
      `<span class="arc-row-badge${b.official ? " is-official" : ""}" title="${esc(b.official ? "Επίσημη ιστορική διάκριση" : "Στατιστικό από τα αποτελέσματα της εβδομάδας")}">${esc(b.label)}${b.value ? ` <em>${esc(b.value)}</em>` : ""}</span>`
    ).join("");
    const points = r.points == null || r.points === "" ? "—" : `${esc(r.points)} PTS`;
    const rank = r.rank == null ? "—" : String(r.rank).padStart(2, "0");
    return `<div class="arc-row${Number(r.rank) <= 3 ? ` m${Number(r.rank)}` : ""}">
      <span class="r">${rank}</span>
      <span class="nmpl">${avHtml(r.pilot)}<span class="arc-pilot-stack"><button class="arc-pilot-name nm" data-pilot="${esc(r.pilot)}" type="button">${esc(String(r.pilot).toUpperCase())}</button></span></span>
      <span class="arc-distinctions">${badgeHtml}</span>
      <span class="t">${fmtTime(r.time)}</span>
      <span class="pt">${points}</span>
    </div>`;
  }).join("") + (list.length > 6 ? `<button class="arc-more" type="button">${arcExpanded ? "ΕΜΦΑΝΙΣΗ ΛΙΓΟΤΕΡΩΝ ↑" : "ΕΜΦΑΝΙΣΗ ΟΛΩΝ (" + list.length + ") ↓"}</button>` : "") : `<div class="arc-empty"><span class="mono">CURRENT ROUND / OFFICIAL ARCHIVE</span><b>NO CLASSIFIED RESULTS</b><p>Δεν υπάρχουν καταγεγραμμένα αποτελέσματα για αυτή την εβδομάδα.</p></div>`;
  hydrateAvatars(rowsBox);
  const arcMoreBtn = rowsBox.querySelector(".arc-more");
  if (arcMoreBtn) arcMoreBtn.addEventListener("click", () => { arcExpanded = !arcExpanded; renderArchiveWeek(d, raw); });
}

// ------------------------------------------------------------------ shareable pilot card
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function shareCurrentPilot() {
  if (!activeDrawer) return;
  const { pilot, d, raw } = activeDrawer;
  const p = d.profiles[pilot] || {};
  const title = pilotTitle(pilot, d, raw);
  const ins = pilotInsight(pilot, d, raw);
  const info = rivalInfo(pilot, d);
  const seasonRank = d.standings.findIndex(x => x.pilot === pilot) + 1;
  const trackRank = info && info.mode === "track" ? info.rank : null;

  await document.fonts.ready;
  const cv = document.createElement("canvas");
  cv.width = 1080; cv.height = 1080;
  const ctx = cv.getContext("2d");

  const bg = ctx.createLinearGradient(0, 0, 1080, 1080);
  bg.addColorStop(0, "#08080d"); bg.addColorStop(.55, "#111119"); bg.addColorStop(1, "#0b1b22");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1080);
  ctx.strokeStyle = "rgba(34,211,238,.18)"; ctx.lineWidth = 2;
  for (let i = -8; i < 16; i++) {
    ctx.beginPath(); ctx.moveTo(i * 110, 1080); ctx.lineTo(i * 110 + 520, 0); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(232,121,249,.28)"; ctx.lineWidth = 4;
  rr(ctx, 34, 34, 1012, 1012, 44); ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(34,211,238,.9)";
  ctx.font = "700 24px 'JetBrains Mono'";
  ctx.fillText("DRH · RACE DIRECTOR CARD", 540, 96);

  ctx.fillStyle = "rgba(34,211,238,.12)";
  rr(ctx, 390, 140, 300, 300, 72); ctx.fill();
  ctx.strokeStyle = "rgba(34,211,238,.6)"; ctx.lineWidth = 5; rr(ctx, 390, 140, 300, 300, 72); ctx.stroke();
  ctx.fillStyle = "#22d3ee";
  ctx.font = "900 132px Archivo";
  ctx.fillText(initials(pilot), 540, 338);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 66px Archivo";
  ctx.fillText(pilot, 540, 535);
  if (title) {
    ctx.fillStyle = title.color.startsWith("var(--") ? "#a78bfa" : title.color;
    ctx.font = "700 28px 'JetBrains Mono'";
    ctx.fillText(title.label.toUpperCase(), 540, 584);
  }

  const stats = [
    ["TRACK", trackRank ? "#" + trackRank : "—"],
    ["SEASON", seasonRank ? "#" + seasonRank : "—"],
    ["POINTS", String(p.points || 0)],
    ["PBS", String(p.pbs || 0)]
  ];
  stats.forEach((s, i) => {
    const x = 100 + i * 225;
    ctx.fillStyle = "rgba(255,255,255,.055)";
    rr(ctx, x, 650, 185, 132, 24); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.42)";
    ctx.font = "700 18px 'JetBrains Mono'";
    ctx.fillText(s[0], x + 92, 694);
    ctx.fillStyle = i === 0 ? "#22d3ee" : i === 1 ? "#e879f9" : i === 2 ? "#facc15" : "#34d399";
    ctx.font = "900 42px Archivo";
    ctx.fillText(s[1], x + 92, 748);
  });

  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,255,255,.42)";
  ctx.font = "700 20px 'JetBrains Mono'";
  ctx.fillText("WEEKLY VERDICT", 100, 850);
  ctx.fillStyle = "rgba(255,255,255,.86)";
  ctx.font = "600 28px Inter";
  let verdict = "Το grid σε περιμένει για τον επόμενο γύρο.";
  if (ins && ins.first_time != null && ins.time != null && ins.first_time > ins.time) {
    verdict = `Από ${fmtTime(ins.first_time)} στα ${fmtTime(ins.time)} αυτή την εβδομάδα.`;
  } else if (info && info.mode === "track" && info.ahead && info.gapAhead != null) {
    verdict = `${fmtGap(info.gapAhead)} μακριά από τον ${info.ahead.pilot}.`;
  }
  ctx.fillText(verdict, 100, 898, 880);
  ctx.fillStyle = "rgba(255,255,255,.38)";
  ctx.font = "700 18px 'JetBrains Mono'";
  ctx.fillText("DRONE RACING HELLAS · SIMRUSH SERIES", 100, 984);

  cv.toBlob(blob => {
    if (!blob) { toast("Δεν δημιουργήθηκε η κάρτα", "⚠"); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `drh-${pilot.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-card.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Η pilot card κατέβηκε", "✓");
  }, "image/png");
}

// ------------------------------------------------------------------ drawer
let activeDrawer = null;

// DRH V109: official weekly awards come exclusively from the bot export.
// The optional ?weekly_titles_demo=1 flag uses a clearly marked local mock fixture.
const DRH_WEEKLY_ICONS = {
  "Week Champion":"🏆", "PB Machine":"🟢", "Rising Star":"🔵",
  "Streak Hunter":"🟠", "Gatekeeper":"🔴", "Close Hunter":"🟣",
  "Consistent Threat":"🟤"
};
let drhWeeklyDemo = null;
const drhWeeklyDemoMode = new URLSearchParams(location.search).get("weekly_titles_demo") === "1";
if (drhWeeklyDemoMode) {
  fetch("sample-weekly-titles.json", { cache: "no-store" })
    .then(r => { if (!r.ok) throw new Error("Demo JSON unavailable"); return r.json(); })
    .then(data => {
      drhWeeklyDemo = Array.isArray(data.weekly_titles) ? data.weekly_titles : [];
      if (activeDrawer) renderOfficialWeeklyAwards(activeDrawer.pilot, activeDrawer.raw);
    })
    .catch(() => { drhWeeklyDemo = []; if (activeDrawer) renderOfficialWeeklyAwards(activeDrawer.pilot, activeDrawer.raw); });
}
function renderOfficialWeeklyAwards(pilotName, raw) {
  let box = document.getElementById("dr-weekly-awards");
  if (!box) {
    box = document.createElement("section");
    box.id = "dr-weekly-awards";
    box.className = "dr-weekly-awards";
    const anchor = document.getElementById("dr-badges");
    if (!anchor) return;
    anchor.insertAdjacentElement("afterend", box);
  }
  const weekly = drhWeeklyDemoMode ? drhWeeklyDemo : raw?.weekly_titles;
  const demoTag = drhWeeklyDemoMode ? `<span class="drwa-demo">DEMO · MOCK DATA</span>` : "";
  const head = `<div class="drwa-head"><span>🎖️ ΕΠΙΣΗΜΟΙ ΤΙΤΛΟΙ ΕΒΔΟΜΑΔΑΣ</span>${demoTag}</div>`;
  if (!Array.isArray(weekly)) {
    box.hidden = true;
    box.innerHTML = "";

    return;
  }
  const key = pilotKey(pilotName);
  const awards = [];
  for (const w of weekly) {
    if (!w || !Array.isArray(w.titles)) continue;
    for (const t of w.titles) {
      if (!t || (pilotKey(t.pilot) !== key && pilotKey(t.pilot_id) !== key)) continue;
      if (!Object.prototype.hasOwnProperty.call(DRH_WEEKLY_ICONS, t.title)) continue;
      awards.push({ week: String(w.week || "—"), date: String(w.awarded_at || ""), title: t.title, desc: String(t.desc || "") });
    }
  }
  if (!awards.length) {
    box.hidden = true;
    box.innerHTML = "";

    return;
  }
  box.hidden = false;
  const counts = new Map();
  for (const a of awards) counts.set(a.title, (counts.get(a.title) || 0) + 1);
  const countsHtml = [...counts].map(([title, count]) => `<span class="drwa-count">${DRH_WEEKLY_ICONS[title]} ${count}× ${esc(title)}</span>`).join("");
  awards.sort((a,b) => b.date.localeCompare(a.date) || b.week.localeCompare(a.week));
  const history = awards.map(a => `<div class="drwa-entry"><div class="drwa-title">${DRH_WEEKLY_ICONS[a.title]} ${esc(a.title)}</div><div class="drwa-meta">${esc(a.week)}${a.desc ? " · " + esc(a.desc) : ""}</div></div>`).join("");
  box.innerHTML = head + `<div class="drwa-sub">${awards.length} ${awards.length === 1 ? "επίσημη απονομή" : "επίσημες απονομές"} · Ιστορικό ανά εβδομάδα</div><div class="drwa-counts">${countsHtml}</div>${history}`;
}

function openDrawer(pilotName, d, raw) {
  // Keep the drawer independent of main()'s locally scoped state.
  // Names in the live grid, season standings, or official duel feed are valid
  // even when the derived profiles map has not created a profile yet.
  const key = pilotKey(pilotName);
  let match = Object.keys(d.profiles || {}).find(name => pilotKey(name) === key);
  if (!match) {
    const duelFeed = Array.isArray(raw?.duels) ? raw.duels : [
      ...(Array.isArray(raw?.duels?.active) ? raw.duels.active : []),
      ...(Array.isArray(raw?.duels?.recent_resolved) ? raw.duels.recent_resolved : [])
    ];
    const listed = duelFeed.some(x => pilotKey(x.pilot_a) === key || pilotKey(x.pilot_b) === key) ||
      (raw?.hot_battles || []).some(x => pilotKey(x.leader) === key || pilotKey(x.chaser) === key) ||
      (d.currentLb || []).some(x => pilotKey(x.pilot) === key) ||
      (d.standings || []).some(x => pilotKey(x.pilot) === key);
    if (!listed) return;
    match = (d.currentLb || []).find(x => pilotKey(x.pilot) === key)?.pilot ||
      (d.standings || []).find(x => pilotKey(x.pilot) === key)?.pilot || pilotName;
    const season = (d.standings || []).find(x => pilotKey(x.pilot) === key);
    d = { ...d, profiles: { ...d.profiles, [match]: {
      pilot: match, points: season?.points || 0, wins: season?.wins || 0,
      podiums: season?.podiums || 0, pbs: 0, appearances: 0,
      bestImprovementPct: 0, best: null, weeks: [], form: []
    } } };
  }
  pilotName = match;
  const p = d.profiles[pilotName];
  activeDrawer = { pilot: pilotName, d, raw };
  const cur = d.currentLb.find(r => r.pilot === pilotName);
  const rankIdx = d.standings.findIndex(s => s.pilot === pilotName);
  const rank = rankIdx >= 0 ? rankIdx + 1 : null;
  const rankCol = rank === 1 ? "var(--yellow)" : rank === 2 ? "#cbd5e1" : rank === 3 ? "var(--amber)" : "var(--cyan)";
  const rankGlow = rank === 1 ? "rgba(250,204,21,.3)" : rank === 2 ? "rgba(203,213,225,.22)" : rank === 3 ? "rgba(251,146,60,.26)" : "var(--line-accent)";

  // --- hero (χρώμα ανάλογα με τη θέση στη σεζόν) ---
  const hero = $("#dr-hero");
  hero.style.setProperty("--dr-glow", rankGlow);
  const av = $("#dr-av");
  av.textContent = initials(pilotName);
  av.classList.remove("has-img");
  loadPilotAvatar(pilotName, avImg => {
    if (!activeDrawer || activeDrawer.pilot !== pilotName) return;
    av.textContent = "";
    av.appendChild(avImg);
    av.classList.add("has-img");
  });
  av.style.borderColor = rankCol;
  av.style.color = rankCol;
  av.style.boxShadow = `0 0 46px ${rankGlow}`;
  $("#dr-nm").textContent = pilotName;
  // The old gamified title (e.g. PB MACHINE) was an inferred award, not a
  // verified official title. Keep the hero factual and unambiguous.
  $("#dr-title").textContent = "";
  const qdParts = [];
  const currentQuad = cur && typeof cur.quad === "string" ? cur.quad.trim() : "";
  if (currentQuad) qdParts.push(`Quad: ${currentQuad}`);
  if (rank) qdParts.push(`#${rank} στη βαθμολογία σεζόν`);
  // A current track rank is only meaningful for an actual recorded lap.
  const curIdx = d.currentLb.findIndex(r => r.pilot === pilotName);
  if (curIdx >= 0 && Number.isFinite(Number(cur.time)) && Number(cur.time) > 0)
    qdParts.push(`#${curIdx + 1} στην τρέχουσα πίστα`);
  $("#dr-qd").textContent = qdParts.length ? qdParts.join(" · ") : "—";

  // Rank trends across different weekly tracks are not comparable and can
  // mislead users (especially when only some weeks have results).
  $("#dr-chips").replaceChildren();

  // insights row του πιλότου για την τρέχουσα εβδομάδα (χρήση σε badge + καμπύλη)
  const ins = raw && raw.insights && Array.isArray(raw.insights.pilots)
    ? raw.insights.pilots.find(x => x.pilot === pilotName && x.class === d.cls) || null
    : null;

  // --- badges: μόνο όσα έχουν κερδηθεί πραγματικά ---
  const badges = [];
  if (ins && ins.improvements >= 2) badges.push(["🔁", `${ins.improvements} PBs αυτή την εβδομάδα`, "rgba(34,211,238,.1)", "var(--cyan)"]);
  if (p.wins > 0) badges.push(["🏆", `${p.wins} ${p.wins === 1 ? "νίκη" : "νίκες"}`, "rgba(250,204,21,.12)", "var(--yellow)"]);
  if (p.podiums > p.wins) badges.push(["🥉", `${p.podiums} podiums`, "rgba(251,146,60,.1)", "var(--amber)"]);
  if ((p.pbs || 0) > 0) badges.push(["📈", `${p.pbs} PBs στη σεζόν`, "rgba(52,211,153,.1)", "var(--emerald)"]);
  if (p.bestImprovementPct) badges.push(["💥", `−${Number(p.bestImprovementPct).toFixed(1)}% σε μία βελτίωση`, "rgba(52,211,153,.07)", "var(--emerald)"]);
  const hb = verifiedRivalries(raw,d).find(b => !b.opened && (b.leader === pilotName || b.chaser === pilotName));
  if (hb) badges.push(["🔥", hb.leader === pilotName ? `κρατάει από ${esc(hb.chaser)}` : `κυνηγάει ${esc(hb.leader)}`, "rgba(239,68,68,.1)", "var(--red)"]);
  $("#dr-badges").innerHTML = badges.length
    ? badges.map(b => `<span class="dr-badge" style="background:${b[2]};color:${b[3]}">${b[0]} ${b[1]}</span>`).join("")
    : `<div class="dr-empty">Κανένα badge ακόμα — το πρώτο PB ή podium σε περιμένει.</div>`;

  renderOfficialWeeklyAwards(pilotName, raw);

  // --- Race Director: προσωπικός επόμενος στόχος + auto-quests ---
  $("#dr-director").innerHTML = renderDirectorBlock(pilotName, d, raw);
  $("#dr-quests").innerHTML = renderQuestsBlock(pilotName, d, raw);

  // --- ενεργή μονομαχία του πιλότου (αν υπάρχει) ---
  const duelBox = $("#dr-duel");
  let myDuel = null;
  if (raw) {
    const du = raw.duels;
    const activeD = Array.isArray(du) ? du : ((du && du.active) || []);
    myDuel = activeD.find(x => !x.resolved && (x.pilot_a === pilotName || x.pilot_b === pilotName)) || null;
  }
  if (myDuel) {
    const opp = myDuel.pilot_a === pilotName ? myDuel.pilot_b : myDuel.pilot_a;
    const myT = myDuel.pilot_a === pilotName ? myDuel.best_time_a : myDuel.best_time_b;
    const opT = myDuel.pilot_a === pilotName ? myDuel.best_time_b : myDuel.best_time_a;
    const lead = duelWinner(myDuel);
    const gap = (myT != null && opT != null) ? Math.abs(myT - opT) : null;
    const status = lead == null ? (gap === 0 ? "Ισοπαλία χρόνου — όλα ανοιχτά." : "Κανείς δεν έχει χρόνο ακόμα — όλα ανοιχτά.")
      : lead === pilotName ? `<b style="color:var(--emerald)">Προηγείσαι</b>${gap != null ? ` κατά <b class="mono">${gap.toFixed(3)}s</b>` : ""} — κράτα το!`
      : `Υστερείς${gap != null ? ` κατά <b class="mono" style="color:var(--orange)">${gap.toFixed(3)}s</b>` : ""} — ώρα για flying laps.`;
    duelBox.innerHTML = `
      <div class="dr-duel">
        <div class="dd-head">⚔️ Μονομαχία σε εξέλιξη</div>
        <div class="dd-pilots">
          <div class="dd-p">
            <div class="dd-n${lead === pilotName ? " lead" : ""}">${esc(pilotName)}</div>
            <div class="dd-t">${myT != null ? fmtTime(myT) : "— ακόμα χρόνο"}</div>
          </div>
          <div class="dd-mid">
            ${gap != null ? `<div class="dd-gap">${gap.toFixed(3)}s</div>` : ""}
            <div class="dd-vs">VS</div>
          </div>
          <div class="dd-p">
            <div class="dd-n${lead === opp ? " lead" : ""}">${esc(opp)}</div>
            <div class="dd-t">${opT != null ? fmtTime(opT) : "— ακόμα χρόνο"}</div>
          </div>
        </div>
        <div class="dd-status">${status}${myDuel.track ? ` · ${esc(myDuel.track)}` : ""}${myDuel.deadline ? ` · λήγει ${parseTs(myDuel.deadline).toLocaleDateString("el-GR", { day: "numeric", month: "short" })}` : ""}</div>
      </div>`;
  } else duelBox.innerHTML = "";

  // --- sparkline χρόνων ανά εβδομάδα (η βελτίωση πάει προς τα πάνω) ---
  drawSpark(p);

  // --- καμπύλη εκμάθησης στο τρέχον track (από insights) ---
  const learnBox = $("#dr-learn");
  if (ins && ins.first_time != null && ins.time != null && ins.first_time > ins.time) {
    const lpct = (ins.first_time - ins.time) / ins.first_time * 100;
    learnBox.innerHTML = `
      <div class="dr-learn">
        <div class="dl-head">📉 Καμπύλη εκμάθησης${d.currentTrack ? " · " + esc(d.currentTrack) : ""}</div>
        <div class="dl-row">
          <span class="dl-from">${fmtTime(ins.first_time)}</span>
          <span style="color:var(--text-3)">→</span>
          <span class="dl-to">${fmtTime(ins.time)}</span>
          <span class="dl-pct">−${lpct.toFixed(1)}%</span>
        </div>
        <div class="dl-sub">${ins.improvements > 0 ? `${ins.improvements} ${ins.improvements === 1 ? "βελτίωση" : "βελτιώσεις"} αυτή την εβδομάδα` : "πρώτος χρόνος της εβδομάδας"}${ins.pos ? ` · P${ins.pos} στο track` : ""}</div>
      </div>`;
  } else learnBox.innerHTML = "";

  // --- μάχη με την κορυφή (μόνο όταν είναι κοντά — έως 30 pts) ---
  const race = $("#dr-race");
  const leader = d.standings[0];
  const raceGap = leader ? leader.points - (p.points || 0) : null;
  if (leader && leader.points > 0 && leader.pilot !== pilotName && raceGap <= 30) {
    const gap = leader.points - (p.points || 0);
    const pct = Math.max(0, Math.min(100, (p.points || 0) / leader.points * 100));
    race.style.display = "";
    race.innerHTML = `
      <div class="rr-head"><span>🎯 Μάχη με την κορυφή</span><span class="mono" style="color:var(--fuchsia)">−${gap} pts</span></div>
      <div class="rr-bar"><div class="rr-fill" style="width:${pct}%"></div></div>
      <div class="rr-sub">${p.points || 0} pts έναντι <b style="color:#fff">${leader.points}</b> του <b style="color:var(--yellow)">${esc(leader.pilot)}</b></div>`;
  } else if (leader && leader.pilot === pilotName && d.standings[1]) {
    race.style.display = "";
    race.innerHTML = `
      <div class="rr-head"><span>👑 Πρωτοπόρος σεζόν</span><span class="mono" style="color:var(--yellow)">+${leader.points - d.standings[1].points} pts</span></div>
      <div class="rr-bar"><div class="rr-fill" style="width:100%;background:linear-gradient(90deg,var(--yellow),var(--amber))"></div></div>
      <div class="rr-sub">Οδηγείς με διαφορά από <b style="color:#fff">${esc(d.standings[1].pilot)}</b> — κράτα το!</div>`;
  } else race.style.display = "none";
  // section ΜΑΧΕΣ: αν δεν υπάρχει ούτε duel ούτε μάχη κορυφής, δείξε empty state
  if (!myDuel && race.style.display === "none") duelBox.innerHTML = `<div class="dr-empty">Καμία ενεργή μάχη αυτή την εβδομάδα.</div>`;

  // stats: 2×2 κάρτες (mock) — season best, καλύτερη εντός-track βελτίωση, points+θέση, εμφανίσεις+podiums
  // (cross-track σύγκριση χρόνων W1→W4 είναι άσκοπη: κάθε εβδομάδα έχει διαφορετικό track)
  const impV = p.bestImprovementPct ? "−" + Number(p.bestImprovementPct).toFixed(1) + "%" : "—";
  const impS = p.bestImprovementPct ? "καλύτερο PB σε track" : "";
  const stats = [
    { v: p.best != null ? fmtTime(p.best) : "—", k: "Season Best", c: "var(--cyan)", tip: "Ο γρηγορότερος χρόνος που έχει καταγράψει ποτέ στη σεζόν" },
    { v: impV, k: "Βελτίωση", s: impS, c: p.bestImprovementPct ? "var(--emerald)" : null, tip: "Η μεγαλύτερη ποσοστιαία βελτίωση από τον πρώτο στον τελευταίο χρόνο μέσα σε ένα track" },
    { v: p.points, k: "Points", s: rank ? `#${rank} στη σεζόν` : "", tip: "Βαθμοί στη βαθμολογία της σεζόν — μαζεύονται από κάθε εβδομαδιαίο track" },
    { v: p.appearances, k: "Εμφανίσεις", s: p.podiums ? `${p.podiums} podium` : "", tip: "Σε πόσα εβδομαδιαία tracks έχει συμμετάσχει · podiums = top-3 τερματισμοί" }
  ];
  $("#dr-stats").innerHTML = stats.map(s => `<div class="dr-stat" data-tip="${esc(s.tip)}"><div class="k">${s.k}</div><div class="v"${s.c ? ` style="color:${s.c}"` : ""}>${s.v}</div>${s.s ? `<div class="s">${esc(s.s)}</div>` : ""}</div>`).join("");
  // form chips
  const form = p.form || [];
  $("#dr-form").innerHTML = form.length ? form.map(r =>
    `<div class="form-chip ${r === 1 ? "y" : r <= 3 ? "g" : "o"}">${r === 1 ? "🏆" : "#" + r}<span class="w">${r === 1 ? "WIN" : "RANK"}</span></div>`).join("")
    : `<div class="dr-empty">Καμία συμμετοχή ακόμα.</div>`;
  $("#dr-digest").innerHTML = renderDigestBlock(pilotName, d, raw);
  // weeks list — με % πίσω από τον νικητή της εβδομάδας (συγκρίνιμο μεταξύ tracks)
  $("#dr-weeks").innerHTML = p.weeks && p.weeks.some(Boolean) ? p.weeks.map((w, i) => {
    if (!w) return "";
    const winBest = d.weeks[i] && d.weeks[i].best;
    const pctBehind = (w.rank > 1 && winBest && w.time != null) ? ((w.time - winBest) / winBest * 100) : null;
    return `<div class="dr-week">
      <span class="w">W${i + 1}</span>
      <span class="pos p${w.rank <= 3 ? w.rank : ""}">${w.rank === 1 ? "🏆" : w.rank}</span>
      <span style="color:rgba(255,255,255,.65)">${esc(d.weeks[i].track)}</span>
      ${pctBehind != null ? `<span class="mono" style="font-size:var(--fs-label);color:var(--text-3);width:52px;text-align:right;flex-shrink:0">+${pctBehind.toFixed(1)}%</span>` : ""}
      <span class="t">${fmtTime(w.time)}</span>
      <span class="pt">+${w.points || 0}p</span>
    </div>`;
  }).join("") : `<div class="dr-empty">Ακόμα χωρίς εμφανίσεις στη σεζόν.</div>`;

  const wasOpen = $("#drawer").classList.contains("on");
  if (!wasOpen) drawerReturnFocus = document.activeElement;
  $("#drawer").inert = false;
  $("#drawer").scrollTop = 0;
  $("#overlay").classList.add("on");
  $("#drawer").classList.add("on");
  document.body.style.overflow = "hidden";
  if (!wasOpen) $("#dr-close").focus();
}
function drawSpark(p) {
  const cv = $("#dr-spark"), meta = $("#dr-spark-meta");
  const pts = (p.weeks || []).map((w, i) => (w && w.time != null) ? { i: i + 1, v: w.time } : null).filter(Boolean);
  if (pts.length < 2) {
    cv.style.display = "none";
    meta.innerHTML = `<span style="color:rgba(255,255,255,.5)">Χρειάζονται 2+ εβδομάδες για γράφημα πορείας.</span>`;
    return;
  }
  cv.style.display = "";
  const dpr = devicePixelRatio || 1;
  const W = cv.offsetWidth || 380, H = 88;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const pad = { l: 8, r: 8, t: 10, b: 16 };
  const lo = Math.min(...pts.map(q => q.v)), hi = Math.max(...pts.map(q => q.v));
  const span = Math.max(hi - lo, 0.001);
  const x = k => pad.l + (pts.length === 1 ? 0 : k / (pts.length - 1)) * (W - pad.l - pad.r);
  // inverted: καλύτερος (μικρότερος) χρόνος πιο ψηλά — η βελτίωση «ανεβαίνει»
  const y = v => pad.t + (v - lo) / span * (H - pad.t - pad.b);
  // area fill
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, "#22d3ee"); grad.addColorStop(1, "#34d399");
  ctx.beginPath();
  pts.forEach((q, k) => { k === 0 ? ctx.moveTo(x(k), y(q.v)) : ctx.lineTo(x(k), y(q.v)); });
  ctx.strokeStyle = grad; ctx.lineWidth = 2.4; ctx.lineJoin = "round"; ctx.stroke();
  ctx.lineTo(x(pts.length - 1), H - pad.b); ctx.lineTo(x(0), H - pad.b); ctx.closePath();
  const fill = ctx.createLinearGradient(0, 0, 0, H);
  fill.addColorStop(0, "rgba(52,211,153,.22)"); fill.addColorStop(1, "rgba(52,211,153,0)");
  ctx.fillStyle = fill; ctx.fill();
  // dots — το PB (καλύτερος χρόνος) τονισμένο
  pts.forEach((q, k) => {
    const isBest = q.v === lo;
    ctx.fillStyle = isBest ? "#34d399" : cssVar("--text-3", "rgba(255,255,255,.55)");
    ctx.beginPath(); ctx.arc(x(k), y(q.v), isBest ? 4 : 2.6, 0, 7); ctx.fill();
    if (isBest) { ctx.strokeStyle = "rgba(52,211,153,.5)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x(k), y(q.v), 7, 0, 7); ctx.stroke(); }
  });
  // week labels
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.font = "9px 'JetBrains Mono'"; ctx.textAlign = "center";
  pts.forEach((q, k) => { if (pts.length <= 10 || k % 2 === 0) ctx.fillText("W" + q.i, x(k), H - 4); });
  ctx.textAlign = "left";
  const first = pts[0].v, best = lo;
  const imp = first > 0 ? (first - best) / first * 100 : 0;
  meta.innerHTML = `<span>W${pts[0].i} ${fmtTime(first)}</span>
    <span style="color:var(--emerald);font-weight:700">PB ${fmtTime(best)} · −${imp.toFixed(1)}%</span>
    <span>W${pts[pts.length - 1].i} ${fmtTime(pts[pts.length - 1].v)}</span>`;
}
let drawerReturnFocus = null, onboardingReturnFocus = null;
function closeDrawer() {
  const drawer = $("#drawer");
  if (!drawer.classList.contains("on")) return;
  $("#overlay").classList.remove("on");
  drawer.classList.remove("on"); drawer.inert = true;
  if (!$("#onboard-modal").classList.contains("on")) document.body.style.overflow = "";
  if (drawerReturnFocus?.isConnected) drawerReturnFocus.focus();
}
function openOnboarding() {
  const modal = $("#onboard-modal");
  onboardingReturnFocus = document.activeElement;
  modal.inert = false; modal.classList.add("on");
  document.body.style.overflow = "hidden";
  $("#onboard-close").focus();
}
function closeOnboarding() {
  const modal = $("#onboard-modal");
  if (!modal.classList.contains("on")) return;
  modal.classList.remove("on"); modal.inert = true;
  if (!$("#drawer").classList.contains("on")) document.body.style.overflow = "";
  if (onboardingReturnFocus?.isConnected) onboardingReturnFocus.focus();
}

// ------------------------------------------------------------------ toast
let toastTimer;
function toast(msg, ic = "✓") {
  $("#toast-ic").textContent = ic;
  $("#toast-tx").textContent = msg;
  $("#toast").classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("on"), 4000);
}

// ------------------------------------------------------------------ live tabs (leaderboard / feed / duels)
// Merged tabs: «Αυτή η εβδομάδα»/«Σεζόν» είναι το leaderboard (data-mode),
// Feed/Duels αλλάζουν panel. Τα παλιά pills Current/Season καταργήθηκαν.
function liveTabsInit() {
  $$("#lt-tabs .lt-tab").forEach(b => b.addEventListener("click", () => {
    $$("#lt-tabs .lt-tab").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    $$(".lt-panel").forEach(p => { p.hidden = p.id !== "ltp-" + b.dataset.tab; });
    if (b.dataset.tab === "lb" && b.dataset.mode && b.dataset.mode !== lbMode) {
      lbMode = b.dataset.mode;
      lbExpanded = false;
      buildLeaderboard(state.derivedByClass[activeClass], state.data, state.error);
    }
  }));
}

// V109: match Navbar.tsx behavior without introducing React or GSAP.
// Down after 100px => hide; up => show; top => transparent; after 50px => glass.
function drhSmartNavInit() {
  const nav = document.querySelector(".top-nav");
  if (!nav) return;
  const toggle = $("#mobile-nav-toggle");
  const closeMenu = (restore=false) => { nav.classList.remove("menu-open"); toggle?.setAttribute("aria-expanded","false"); if(restore) toggle?.focus(); };
  toggle?.addEventListener("click",()=> { const open = nav.classList.toggle("menu-open"); toggle.setAttribute("aria-expanded",String(open)); if(open) nav.classList.remove("drh-nav-hidden"); });
  nav.querySelectorAll(".nav-links a").forEach(link=>link.addEventListener("click",()=>closeMenu()));
  nav.addEventListener("keydown",e=>{ if(e.key==="Escape"&&nav.classList.contains("menu-open")){e.preventDefault();closeMenu(true);} });
  document.addEventListener("click",e=>{if(!nav.contains(e.target))closeMenu();});
  let lastY = Math.max(0, window.scrollY);
  let queued = false;
  const update = () => {
    queued = false;
    const y = Math.max(0, window.scrollY);
    const delta = y - lastY;
    const menuOpen = nav.matches(":focus-within") || nav.classList.contains("menu-open") || document.body.classList.contains("menu-open");
    nav.classList.toggle("drh-nav-scrolled", y > 50);
    if (y <= 100 || menuOpen || delta < -1) {
      nav.classList.remove("drh-nav-hidden");
    } else if (delta > 1 && y > 100) {
      nav.classList.add("drh-nav-hidden");
    }
    lastY = y;
  };
  window.addEventListener("scroll", () => {
    if (!queued) { queued = true; requestAnimationFrame(update); }
  }, { passive: true });
  window.addEventListener("resize", () => { lastY = Math.max(0, window.scrollY); nav.classList.remove("drh-nav-hidden"); }, { passive: true });
  nav.addEventListener("focusin", () => nav.classList.remove("drh-nav-hidden"));
  update();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", drhSmartNavInit, { once: true });
else drhSmartNavInit();

// ------------------------------------------------------------------ reveal on scroll
function revealInit() {
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { threshold: .12 });
  $$(".reveal").forEach(el => io.observe(el));
}

// ------------------------------------------------------------------ float drift (drh-website parallax)
function floatInit() {
  const els = $$("[data-float]");
  if (!els.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let raf = 0;
  const update = () => {
    raf = 0;
    const vh = innerHeight;
    els.forEach(el => {
      const speed = parseFloat(el.dataset.float || "0.05");
      const r = el.getBoundingClientRect();
      const offset = r.top + r.height / 2 - vh / 2;
      el.style.transform = `translate3d(0,${(-offset * speed).toFixed(1)}px,0)`;
    });
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  update();
}

// ------------------------------------------------------------------ card glow (bound once)
// global cursor glow — ακολουθεί τον κέρσορα σε όλο το backdrop της σελίδας
addEventListener("mousemove", e => {
  const de = document.documentElement.style;
  de.setProperty("--mx", e.clientX + "px");
  de.setProperty("--my", e.clientY + "px");
}, { passive: true });
function cardGlow() {
  $$(".card").forEach(c => {
    c.addEventListener("mousemove", e => {
      const r = c.getBoundingClientRect();
      c.style.setProperty("--mx", (e.clientX - r.left) + "px");
      c.style.setProperty("--my", (e.clientY - r.top) + "px");
    });
  });
}

// ------------------------------------------------------------------ main
(async function main() {
  heroTitle();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const heroVideo = $("#hero video");
  const motionUpdate = () => { if (heroVideo && motion.matches) { heroVideo.autoplay = false; heroVideo.pause(); } else if (heroVideo) { heroVideo.autoplay = true; heroVideo.play().catch(()=>{}); } };
  motionUpdate(); motion.addEventListener?.("change",motionUpdate);
  revealInit();
  liveTabsInit();
  floatInit();
  cardGlow();

  // First paint is independent of GitHub latency. The snapshot is explicitly
  // labelled offline until a validated network export replaces it.
  let state = getInitialSnapshotState();
  activeClass = state.classes[0];

  // Independent section renderers. Each section owns its DOM subtree; feed
  // updates only touch sections whose input slice changed. Class switches
  // intentionally invalidate every section. Keep Hero/Reveal/RD together:
  // they share the official announcement deduplication state.
  const sectionSignatures = new Map();
  const sectionRenderers = {
    shell(d) {
      ACTIVE_AVATAR_DATA = state.data;
      const hs = $("#hero-season-text");
      if (hs) hs.textContent = (state.data.season || "—") + " SEASON";
      buildClassBar(state);
    },
    announcements(d) {
      buildHeroStats(d, state.data, state.error);
      buildReveal(state.data, d);
      buildHeroRadio(state.data, d);
      renderInlineRaceRadio(state.data, d);
    },
    competition(d) {
      buildTitleFight(d, state.data);
      buildLeaderboard(d, state.data, state.error);
      buildDuels(state.data, d);
      buildSpotlight(d, state.data);
    },
    season(d) {
      buildSidebar(state.data, d);
      buildArchive(d, state.data);
      buildHallOfFame(d, state.data);
    }
  };
  function sectionInputs() {
    const raw = state.data;
    return {
      shell: [raw.season, raw.pilots, raw.avatars, state.classes, activeClass],
      announcements: [raw.race_director_messages, raw.current_track, raw.track_display,
        raw.week_no, raw.season, raw.generated_at, raw.current_leaderboard, raw.track_reveal, raw.trackReveal,
        raw.insights, raw.season_standings, raw.history, raw.hot_battles, raw.duels, raw.pilot_of_the_week, state.feedStatus, state.error, activeClass],
      competition: [raw.current_leaderboard, raw.season_standings, raw.insights,
        raw.hot_battles, raw.duels, raw.history, raw.weekly_titles, raw.week_no, raw.current_track, raw.season, raw.rounds_completed, raw.pilot_of_the_week, raw.pilots, raw.avatars, activeClass, state.error],
      season: [raw.history, raw.season_standings, raw.hall_of_fame,
        raw.pilot_stats, raw.current_track, raw.week_no, raw.current_leaderboard, raw.hot_battles, raw.season, raw.pilots, raw.avatars, activeClass]
    };
  }
  function renderSections(force = false) {
    const d = state.derivedByClass[activeClass];
    const inputs = sectionInputs();
    for (const [name, render] of Object.entries(sectionRenderers)) {
      const signature = JSON.stringify(inputs[name]);
      if (force || sectionSignatures.get(name) !== signature) {
        render(d);
        sectionSignatures.set(name, signature);
      }
    }
    $$(".nm[data-pilot], .tf-name[data-pilot], .pod .name[data-pilot]").forEach(el => { if (!el.matches("button,a")) { el.setAttribute("role","button"); el.tabIndex = el.dataset.pilot ? 0 : -1; } });
    renderFeedHealth();
    if ($("#points-dialog")?.open || $("#onboard-modal.on")) updateOfficialGuidance();
  }
  function renderAll() { renderSections(true); }

  // Feed health is independent of the competition payload. Do not rebuild
  // the leaderboard, video iframe, or open drawer just because the network
  // went offline/online while the published results stayed unchanged.
  function renderFeedHealth() {
    const status = state.feedStatus || "snapshot";
    const updated = $("#live-updated");
    if (updated) {
      const date = parseTs(state.data.generated_at);
      const stamp = Number.isFinite(date.getTime()) ? date.toLocaleString("el-GR", {timeZone: "Europe/Athens", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}) : "—";
      const label = status === "verified" ? "SYNCED" : status === "stale" ? "STALE" : "SNAPSHOT";
      updated.dataset.status = status;
      updated.textContent = `${label} · ${stamp}`;
      updated.title = "Ώρα δημιουργίας export (Ελλάδα) / Export time (Europe/Athens)";
    }
    const registry = $("#rc-registry-status");
    if (registry) registry.textContent = status.toUpperCase();
    const ticker = $("#tk-sync");
    if (ticker) { ticker.textContent = status === "verified" ? "CONNECTED" : status.toUpperCase(); ticker.style.color = status === "verified" ? "var(--emerald)" : "var(--yellow)"; }
    const badge = $("#drh-feed-badge");
    if (badge) {
      badge.dataset.status = status;
      const label = badge.lastChild;
      if (label && label.nodeType === Node.TEXT_NODE) {
        label.textContent = status === "verified" ? "VERIFIED FEED" : status === "stale" ? "STALE FEED" : "SNAPSHOT";
      }
    }
    window.__drhFeedStatus = status;
    const banner = $("#err-banner");
    if (banner) banner.classList.toggle("on", state.error);
  }

  renderAll();
  if (typeof ResizeObserver !== "undefined") {
    const progress = $("#lb-progression");
    const observer = new ResizeObserver(() => {
      if (lbMode === "progression" && progress.clientWidth > 0 && Number(progress.dataset.chartWidth) !== progress.clientWidth) {
        if (progress.dataset.chartWidth !== String(Math.max(220,progress.clientWidth))) renderProgression(state.derivedByClass[activeClass],state.data);
      }
    });
    observer.observe(progress);
  }
  startCountdown(state.data);

  // data.js owns the only refresh timer. An unchanged payload must not
  // reset interactive state or reload an embedded Track Reveal video.
  addEventListener("drh:data", event => {
    state = event.detail.state;
    if (!event.detail.dataChanged) {
      renderFeedHealth();
      if ($("#points-dialog")?.open || $("#onboard-modal.on")) updateOfficialGuidance();
      return;
    }
    if (!state.classes.includes(activeClass)) activeClass = state.classes[0];
    const drawer = $("#drawer");
    const drawerWasOpen = drawer && drawer.classList.contains("on");
    const drawerScroll = drawerWasOpen ? drawer.scrollTop : 0;
    const selectedPilot = drawerWasOpen && activeDrawer ? activeDrawer.pilot : null;
    renderSections();
    // Keep the currently selected pilot's details in sync with new results.
    // The old derived profile must not remain visible after a feed update.
    if (selectedPilot) {
      const derived = state.derivedByClass[activeClass];
      if (derived && derived.profiles[selectedPilot]) {
        openDrawer(selectedPilot, derived, state.data);
        drawer.scrollTop = drawerScroll;
      } else {
        closeDrawer();
      }
    }
    if (!state.error) toast("Live data ανανεώθηκε", "⟳");
  });

  // class switcher (delegated — pills are re-rendered)
  $("#class-pills").addEventListener("click", e => {
    const b = e.target.closest(".cls-pill"); if (!b) return;
    if (b.dataset.cls === activeClass) return;
    activeClass = b.dataset.cls;
    lbExpanded = false;
    renderAll();
  });

  // show more
  $("#lb-more").addEventListener("click", () => { lbExpanded = !lbExpanded; buildLeaderboard(state.derivedByClass[activeClass], state.data, state.error); });
  // pilot drawer (delegate)
  document.addEventListener("click", e => {
    const nm = e.target.closest(".nm[data-pilot], .tf-name[data-pilot], .pod .name[data-pilot]");
    if (nm) {
      const name = nm.dataset.pilot;
      const d = state.derivedByClass[activeClass];
      if (name) { e.preventDefault(); openDrawer(name, d, state.data); }
    }
  });
  $("#dr-close").addEventListener("click", closeDrawer);
  $("#overlay").addEventListener("click", closeDrawer);
  const drShare = $("#dr-share");
  if (drShare) drShare.addEventListener("click", shareCurrentPilot);

  // Official information only: no fallback scoring table or local rule engine.
  const pointsDialog = $("#points-dialog"), pointsOpen = $("#points-open");
  function updateOfficialGuidance() {
    const raw = state.data || {};
    const status = state.feedStatus === "verified" && !state.error ? "RACE DIRECTOR / VERIFIED FEED" : "RACE DIRECTOR / CACHED OR UNVERIFIED EXPORT";
    const rules = raw.championship_rules;
    const table = rules?.points_table;
    const valid = rules?.version === 1 && Array.isArray(table) && table.length > 0 && table.every(v => Number.isSafeInteger(v) && v >= 0) && typeof rules.award_rule === "string" && typeof rules.season_rule === "string" && typeof rules.outside_table_rule === "string" && Array.isArray(rules.tie_break) && rules.tie_break.length > 0 && rules.tie_break.every(v => typeof v === "string" && v.trim());
    $("#points-content").innerHTML = valid ? `<p class="points-source">${esc(status)}</p><p>${esc(rules.award_rule)}</p><div class="points-table" role="group" aria-label="Πίνακας βαθμών">${table.map((v,i)=>`<div><span>P${i+1}</span><b>${v}</b></div>`).join("")}</div><p>${esc(rules.outside_table_rule)}</p><h3>SEASON STANDINGS</h3><p>${esc(rules.season_rule)}</p><h3>TIEBREAK RULES</h3><ol>${rules.tie_break.map(v=>`<li>${esc(v)}</li>`).join("")}</ol>` : `<p>Οι επίσημοι κανόνες βαθμολόγησης δεν έχουν δημοσιευτεί ακόμη στο διαθέσιμο export του Race Director.</p>`;
    const entry = raw.participation_guidance;
    const steps = entry?.steps;
    $("#ob-instructions").innerHTML = entry?.version === 1 && Array.isArray(steps) && steps.length && steps.every(v=>v && typeof v.title === "string" && typeof v.text === "string") ? `<p class="ob-notice">${esc(status)}</p>${steps.map((v,i)=>`<div class="ob-step"><span class="ob-n">${i+2}</span><span><b>${esc(v.title.replace(/\bBot\b/gi,"Race Director"))}</b><span class="ob-step-copy">${esc(v.text.replace(/\bBot\b/gi,"Race Director"))}</span></span></div>`).join("")}` : `<p class="ob-notice">Οι επίσημες οδηγίες συμμετοχής δεν είναι διαθέσιμες από τον Race Director ακόμη. Ζήτησε πληροφορίες από τους διοργανωτές.</p>`;
  }
  pointsOpen.addEventListener("click", () => { updateOfficialGuidance(); pointsDialog.showModal(); $("#points-close").focus(); });
  $("#points-close").addEventListener("click", () => pointsDialog.close());
  pointsDialog.addEventListener("close", () => pointsOpen.focus());
  pointsDialog.addEventListener("click", e => { if(e.target === pointsDialog) { const r=pointsDialog.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) pointsDialog.close(); } });
  $("#onboard-band-open").addEventListener("click", () => { updateOfficialGuidance(); openOnboarding(); });
  // onboarding modal
  const obOpen = $("#onboard-open"), obClose = $("#onboard-close"), obModal = $("#onboard-modal"), obLive = $("#onboard-live");
  if (obOpen) obOpen.addEventListener("click", () => { updateOfficialGuidance(); openOnboarding(); });
  if (obClose) obClose.addEventListener("click", closeOnboarding);
  if (obModal) obModal.addEventListener("click", e => { if (e.target === obModal) closeOnboarding(); });
  if (obLive) obLive.addEventListener("click", closeOnboarding);

  addEventListener("keydown", e => {
    if (pointsDialog.open) return;
    const modal = $("#onboard-modal.on") || $("#drawer.on");
    if (e.key === "Escape") { if ($("#onboard-modal.on")) closeOnboarding(); else closeDrawer(); return; }
    if (modal && e.key === "Tab") {
      const items = [...modal.querySelectorAll('button:not([disabled]),a[href],input,[tabindex="0"]')].filter(el => el.getClientRects().length && !el.closest('[hidden],[inert]') && getComputedStyle(el).visibility !== "hidden");
      if (items.length && (e.shiftKey ? document.activeElement === items[0] || !modal.contains(document.activeElement) : document.activeElement === items.at(-1) || !modal.contains(document.activeElement))) { e.preventDefault(); (e.shiftKey ? items.at(-1) : items[0]).focus(); }
    } else if ((e.key === "Enter" || e.key === " ") && e.target.matches('[role="button"][data-pilot]') && !e.target.matches('button,a')) { e.preventDefault(); e.target.click(); }
  });

  // retry
  $("#retry-btn").addEventListener("click", async () => {
    // Retry performs a network request; initData() would only return cached data.
    state = await fetchNow();
    toast(state.error ? "Ακόμα offline — δείχνουμε snapshot" : "Επανασύνδεση επιτυχής", state.error ? "⚠" : "✓");
  });

  // Fetch only after the initial snapshot paint and all listeners are ready.
  void initData();
})();


// Race Director events are authoritative only when present in the active site_data.json.
// Older snapshot messages must never be merged into newer online events.
function rdMatchesCurrentWeek(message, raw) {
  if (!message || !raw) return false;
  const week = Number(raw.week_no);
  const msgWeek = Number(message.week ?? message.week_no);
  if (!Number.isFinite(week) || !Number.isFinite(msgWeek) || week !== msgWeek) return false;
  const normalize = value => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (message.track && raw.current_track && normalize(message.track) !== normalize(raw.current_track)) return false;
  if (message.season != null && raw.season != null && String(message.season) !== String(raw.season)) return false;
  return true;
}

// V61 · Five contextual Race Director stations; only authentic messages are broadcast.
// Empty official stations are hidden; derived intelligence remains independent.
function rdStationCategory(m) {
  const cat = String(m.category || "general").toLowerCase();
  // Legacy bot announcements can carry unknown/general despite explicit track-open text.
  if (["general", "unknown", "track_reveal"].includes(cat) && /άνοιξε ο διάδρομος|track (?:is )?(?:open|revealed)/iu.test(m.text || "")) return "track_reveal";
  return cat;
}
function renderInlineRaceRadio(raw, d) {
  const live = Array.isArray(raw?.race_director_messages) ? [...raw.race_director_messages] : [];
  // The bot retains the official reveal briefing separately from its rolling radio feed.
  const reveal = raw?.track_reveal;
  const briefing = reveal?.briefing;
  const trackKey = value => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (briefing && typeof briefing.text === "string" && rdClean(briefing.text) &&
      revealMatchesRound(reveal,raw,d) &&
      raw.week_no != null && Number.isFinite(Number(raw.week_no))) {
    live.unshift({ ...briefing, category: "track_reveal", track: reveal.track,
      week: briefing.week ?? briefing.week_no ?? raw.week_no, season: briefing.season ?? raw.season });
  }
  const messages = [];
  const seenIds = new Set();
  const seenText = new Set();
  for (const m of live) {
    if (!m || typeof m.text !== "string" || !rdClean(m.text) || !rdMatchesCurrentWeek(m, raw)) continue;
    const id = String(m.id || "").trim();
    const text = m.text.trim();
    if ((id && seenIds.has(id)) || seenText.has(text)) continue;
    if (id) seenIds.add(id);
    seenText.add(text);
    messages.push(m);
  }
  messages.sort((a,b) => parseTs(b.created_at || b.date).getTime() - parseTs(a.created_at || a.date).getTime());
  const used = new Set();
  if (window.__drhHeroMessage && String(window.__drhHeroMessage.category || "").toLowerCase() !== "track_reveal") {
    used.add(String(window.__drhHeroMessage.text || "").trim());
  }
  const stations = [
    {id:"drh-inline-reveal", cats:["track_reveal"], title:"TRACK REVEAL", limit:1},
    {id:"drh-inline-timing", cats:["timing","championship"], title:"LIVE TIMING", limit:3},
    {id:"drh-inline-duels", cats:["duels"], title:"OFFICIAL DUELS", limit:2},
    {id:"drh-inline-paddock", cats:["rivalries"], title:"RIVALRY RADAR", limit:2},
    {id:"drh-inline-breakthrough", cats:["community"], title:"COMMUNITY UPDATES", limit:2}
  ];
  const palette = {timing:"#22d3ee",championship:"#facc15",track_reveal:"#e879f9",duels:"#facc15",rivalries:"#fb923c",community:"#34d399"};
  // §5.3/§10: κάθε RD παίρνει το accent του SECTION του (όχι της κατηγορίας του μηνύματος)
  const stationAccent = {
    "drh-inline-reveal": "#e879f9",      // track reveal → fuchsia
    "drh-inline-timing": "#22d3ee",      // timing → cyan
    "drh-inline-duels": "#fb923c",       // challenges/duels → orange
    "drh-inline-paddock": "#34d399",     // community paddock → emerald
    "drh-inline-breakthrough": "#34d399" // community → emerald
  };
  function makeRadio(msg,i,cat,accent) {
    const item=document.createElement("article"); item.className="drh-radio-item"; item.dataset.rdCat=cat;
    item.style.setProperty("--radio-color",accent||palette[cat]||"#a78bfa");
    item.style.animationDelay=Math.min(i*90,540)+"ms";
    const head=document.createElement("div");head.className="drh-radio-head";
    const label=document.createElement("span");label.textContent="RACE DIRECTOR / "+(cat==="rivalries"?"RIVALRY RADAR":cat==="duels"?"OFFICIAL DUELS":cat.replace(/_/g," ")).toUpperCase();
    const date=document.createElement("time");date.textContent=fmtRdDate(msg.created_at||msg.date);
    head.append(label,date);
    const body=document.createElement("div");body.className="drh-radio-text";body.textContent=rdClean(msg.text);
    item.append(head,body);return item;
  }
  // Derived site intelligence: πραγματικά νούμερα από το ενεργό export.
  // Ποτέ δεν παρουσιάζεται ως επίσημη ανακοίνωση — ο RD κρατά τον ρόλο του.
  function makeIntel(station, dd) {
    const lines = [];
    const sea = (dd && dd.standings) || [];
    const cur = ((dd && dd.currentLb) || []).filter(r => Number.isFinite(Number(r.time)) && Number(r.time) > 0);
    const sortedCur = [...cur].sort((a, b) => Number(a.time) - Number(b.time));
    const fmtT = fmtTime;
    if (station.id === "drh-inline-reveal") {
      const track = (dd && (dd.trackDisplay || dd.currentTrack)) || null;
      if (track) lines.push(`Ενεργός διάδρομος: «${track}» — Εβδομάδα ${dd.weekNo != null ? dd.weekNo : "·"} / Κατηγορία ${String(dd.cls || "—").toUpperCase()}.`);
      if (sortedCur.length) lines.push(`${sortedCur.length} πιλότοι έχουν καταγεγραμμένο χρόνο αυτή την εβδομάδα.`);
    } else if (station.id === "drh-inline-timing") {
      if (sea.length >= 2) {
        const gap = Number(sea[0].points) - Number(sea[1].points);
        lines.push(`Κορυφή βαθμολογίας: ${sea[0].pilot} με ${sea[0].points} βαθμούς — +${gap} από τον ${sea[1].pilot}.`);
      } else if (sea.length === 1) {
        lines.push(`${sea[0].pilot} βρίσκεται στην κορυφή της βαθμολογίας με ${sea[0].points} βαθμούς.`);
      }
      if (sortedCur.length) lines.push(`Ταχύτερος χρόνος εβδομάδας: ${sortedCur[0].pilot} — ${fmtT(sortedCur[0].time)}.`);
    } else if (station.id === "drh-inline-duels") {
      if (sortedCur.length) lines.push(`${sortedCur.length} πιλότοι στο grid της εβδομάδας — το duel feed ενεργοποιείται με την πρώτη επίσημη κλήση.`);
      const rounds = dd && dd.roundsCompleted != null ? dd.roundsCompleted : ((dd && dd.weeks) || []).length;
      if (rounds) lines.push(`Ολοκληρωμένοι γύροι σεζόν: ${rounds}.`);
    } else if (station.id === "drh-inline-paddock") {
      const battle = verifiedRivalries(raw,dd).find(b=>!b.opened);
      if (battle) lines.push(`Πιο κοντινή μάχη: ${battle.leader} vs ${battle.chaser} — διαφορά ${fmtGap(battle.verifiedGap)}.`);
      if (sortedCur.length >= 2) {
        const g = Number(sortedCur[1].time) - Number(sortedCur[0].time);
        lines.push(`Στην τρέχουσα πίστα, ${sortedCur[0].pilot} κρατάει από τον ${sortedCur[1].pilot} με ${fmtGap(g)}.`);
      }
    } else if (station.id === "drh-inline-breakthrough") {
      const profiles = Object.values((dd && dd.profiles) || {});
      const byPbs = profiles.filter(x => (x.pbs || 0) > 0).sort((a, b) => (b.pbs || 0) - (a.pbs || 0))[0];
      if (byPbs) lines.push(`Περισσότερα προσωπικά ρεκόρ σεζόν: ${byPbs.pilot} — ${byPbs.pbs} PBs.`);
      const byImp = profiles.filter(x => x.bestImprovementPct > 0).sort((a, b) => b.bestImprovementPct - a.bestImprovementPct)[0];
      if (byImp) lines.push(`Μεγαλύτερη βελτίωση σεζόν: ${byImp.pilot} — −${Number(byImp.bestImprovementPct).toFixed(1)}% σε μία εβδομάδα.`);
    }
    if (!lines.length) return null;
    const item = document.createElement("article");
    item.className = "drh-radio-item drh-radio-intel";
    item.style.setProperty("--radio-color", stationAccent[station.id] || palette[station.cats[0]] || "#a78bfa");
    const head = document.createElement("div"); head.className = "drh-radio-head";
    const label = document.createElement("span"); label.textContent = "SITE INTELLIGENCE / " + station.title;
    const tag = document.createElement("span"); tag.className = "drh-intel-tag"; tag.textContent = "DERIVED";
    head.append(label, tag);
    const body = document.createElement("div"); body.className = "drh-radio-text";
    body.innerHTML = lines.map(l => `<div>${esc(l)}</div>`).join("");
    item.append(head, body);
    return item;
  }
  // RD first: derived intelligence is a fallback only, per station.
  for (const station of stations) {
    const el=document.getElementById(station.id);if(!el)continue;
    const matching=messages.filter(m => {
      if (!station.cats.includes(rdStationCategory(m)) || used.has(String(m.text).trim())) return false;
      // All stations share the same current-week/track contract.
      // Official duels and statistical rivalries remain separate categories.
      return true;
    }).slice(0,station.limit);
    el.replaceChildren(); el.hidden=false;
    el.style.setProperty("--radio-color", stationAccent[station.id] || palette[station.cats[0]] || "#a78bfa");
    if (!matching.length) {
      const intel = makeIntel(station, d);
      if (intel) el.append(intel);
      else el.hidden = true;
      continue;
    }
    for (const [i,m] of matching.entries()) {
      used.add(String(m.text).trim());
      const item = makeRadio(m,i,rdStationCategory(m), stationAccent[station.id]);
      el.append(item);
    }
  }
}
