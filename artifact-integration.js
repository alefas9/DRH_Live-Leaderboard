/* Live artifact compositions. Presentation only; source data remains canonical. */
window.DRH_ARTIFACTS = (() => {
  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value == null || value === "" ? "—" : String(value);
  };
  const padWeek = value => value == null ? "—" : String(value).padStart(2, "0");
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);

  function renderRegistry({ trackName, d, raw, feedState, field }) {
    const season = raw.season || d.season || "2026";
    setText("rc-registry-week", `DRH/W${padWeek(d.weekNo)} · SEASON ${season}`);
    setText("rc-registry-track", String(trackName || "—").toUpperCase());
    setText("rc-registry-class", String(d.cls || "—").toUpperCase());
    setText("rc-registry-field", field ? `${field} PILOTS` : "AWAITING GRID");
    setText("rc-registry-status", String(feedState || "snapshot").toUpperCase());
    setText("rc-registry-active", field ? "ACTIVE" : "OPEN");
  }

  function renderChampionship({ a, b, c, third, season, cls }) {
    const box = document.getElementById("ch-contenders");
    if (!box) return;
    const contenders = (third ? [a, b, c] : [a, b]).filter(Boolean);
    setText("tf-meta", `SEASON ${season || "2026"} / CLASS ${String(cls || "—").toUpperCase()}`);
    setText("ch-round-state", third ? `3 CONTENDERS · P1–P3 +${numeric(a.points)-numeric(c.points)} PTS` : b ? "2 CONTENDERS" : "AWAITING CHALLENGER");
    setText("mc-sub", b
      ? "βαθμοί διαφοράς στην κορυφή της σεζόν"
      : "Δεν υπάρχει ακόμη επίσημη διαφορά — αναμένεται αντίπαλος.");
    setText("mc-context", b ? "P1 → P2 / OFFICIAL SEASON DELTA" : "TITLE FIGHT / STANDBY");

    const gapPoints = (() => {
      const p1 = a ? numeric(a.points) : NaN, p2 = b ? numeric(b.points) : NaN;
      return Number.isFinite(p1) && Number.isFinite(p2) ? Math.max(0, p1 - p2) : null;
    })();
    box.classList.toggle("ch-three-way",third);
    box.classList.toggle("ch-two-way",!third && contenders.length === 2);
    const divider = `<div class="ch-gap-divider" aria-hidden="true">${gapPoints != null ? `<span class="ch-gap-num">+${gapPoints}</span><span class="ch-gap-lab mono">P1 / P2 GAP</span>` : ""}</div>`;
    box.innerHTML = contenders.map((pilot, index) => {
      const position = index + 1;
      const leader = position === 1;
      const name = String(pilot.pilot || "—");
      const points = pilot.points == null || pilot.points === "" ? "—" : String(pilot.points);
      const avatar = typeof avHtml === "function" ? avHtml(name) : "";
      return `<div class="ch-contender ch-p${position}${leader ? " ch-contender--leader" : ""}">
        <div class="ch-position"><b>P${position}</b><span class="mono">${leader ? "LEADER" : "CONTENDER"}</span></div>
        <div class="ch-avatar">${avatar}</div>
        <div class="ch-identity">
          <span class="ch-status mono">${leader ? "CHAMPIONSHIP LEADER" : "TITLE CONTENDER"}</span>
          <button class="ch-name nm" type="button" data-pilot="${escapeHtml(name)}">${escapeHtml(name.toUpperCase())}</button>
        </div>
        <div class="ch-points"><b>${escapeHtml(points)}</b><span class="mono">POINTS</span></div>
      </div>`;
    }).map((item,i) => i === 1 && !third ? divider + item : item).join("") + (!b ? `<div class="ch-pending">
      <span class="ch-pending-mark mono" aria-hidden="true">P2</span>
      <div><span class="ch-status mono">TITLE FIGHT / STANDBY</span><b>AWAITING CHALLENGER</b><p>Η μάχη του τίτλου εμφανίζεται όταν υπάρχει επίσημος αντίπαλος.</p></div>
    </div>` : "");

    if (typeof hydrateAvatars === "function") hydrateAvatars(box);
  }

  return { renderRegistry, renderChampionship };
})();
