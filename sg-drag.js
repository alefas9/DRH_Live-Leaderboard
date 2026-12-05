/* DRH Supergraphics — drag positioning + band bg mover (debug tool, inert χωρίς ?sg=1) */
(function () {
  if (!/[?&]sg=1/.test(location.search)) return;

  const S = (el, st) => Object.assign(el.style, st);

  function secId(el) {
    const s = el.closest("section[id],header#hero");
    return s ? s.id : "?";
  }

  const imgs = [...document.querySelectorAll(".sg-slot .sg")];
  imgs.forEach(img => {
    const slot = img.closest(".sg-slot");
    S(slot, { zIndex: "999" });
    const sr = slot.getBoundingClientRect();
    const ir = img.getBoundingClientRect();
    S(img, {
      left: Math.round(ir.left - sr.left) + "px",
      top: Math.round(ir.top - sr.top) + "px",
      right: "auto", bottom: "auto", transform: "none",
      width: Math.round(ir.width) + "px",
      height: Math.round(ir.height) + "px",
      opacity: "0.18",
      outline: "1px dashed rgba(34,211,238,.85)",
      cursor: "grab",
      pointerEvents: "auto"
    });

    let sx, sy, ol, ot, on = false, ow = 0, oh = 0;
    img.addEventListener("pointerdown", e => {
      on = true; sx = e.clientX; sy = e.clientY;
      ol = parseFloat(img.style.left) || 0;
      ot = parseFloat(img.style.top) || 0;
      const r = img.getBoundingClientRect(); ow = r.width; oh = r.height;
      img.setPointerCapture(e.pointerId);
      img.style.cursor = "grabbing";
      e.preventDefault();
    });
    img.addEventListener("pointermove", e => {
      if (!on) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      img.style.left = (ol + dx) + "px";
      img.style.top = (ot + dy) + "px";
      if (e.ctrlKey || e.shiftKey) {
        const factor = Math.max(0.1, 1 + dx / 200);
        img.style.width = (ow * factor) + "px";
        img.style.height = (oh * factor) + "px";
      }
      report();
    });
    img.addEventListener("wheel", e => {
      e.preventDefault();
      const r = img.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      img.style.width = (r.width * factor) + "px";
      img.style.height = (r.height * factor) + "px";
      report();
    }, { passive: false });
    const up = () => { on = false; img.style.cursor = "grab"; report(); };
    img.addEventListener("pointerup", up);
    img.addEventListener("pointercancel", up);
  });

  // Πάνελ
  const panel = document.createElement("div");
  panel.id = "sg-panel";
  S(panel, {
    position: "fixed", bottom: "12px", right: "12px", zIndex: "99999",
    background: "#0a0a0f", border: "1px solid rgba(34,211,238,.4)",
    padding: "10px 12px", font: "11px/1.6 ui-monospace,monospace",
    color: "#22d3ee", maxWidth: "380px", borderRadius: "4px"
  });
  const head = document.createElement("div");
  const body = document.createElement("div");
  const btn = document.createElement("button");
  btn.textContent = "📋 Copy CSS";
  S(btn, { marginTop: "8px", padding: "5px 12px", background: "#22d3ee", color: "#0a0a0f", border: "0", cursor: "pointer", font: "inherit", fontWeight: "700" });
  panel.append(head, body, btn);
  document.body.appendChild(panel);
  head.textContent = "DRAG MODE — σύρε για θέση · ctrl/shift+σύρε Ή ροδέλα = μέγεθος · πάρε το CSS:";

  function cssText() {
    return imgs.map(img => {
      const id = secId(img);
      const l = Math.round(parseFloat(img.style.left) || 0);
      const t = Math.round(parseFloat(img.style.top) || 0);
      const w = Math.round(img.getBoundingClientRect().width);
      const h = Math.round(img.getBoundingClientRect().height);
      return `#${id} .sg-slot .sg{left:${l}px;top:${t}px;width:${w}px;height:${h}px}`;
    }).join("\n");
  }

  function report() {
    body.innerHTML = cssText().split("\n").map(c => `<div>${c}</div>`).join("");
  }

  btn.onclick = () => {
    navigator.clipboard.writeText(cssText()).then(() => { btn.textContent = "✓ Copied — στείλ' το μου"; });
  };

  report();
})();

/* Band background mover — κουμπί toggle, χωρίς modifier (για "DRH // YOUR MOVE") */
(function () {
  if (!/[?&]sg=1/.test(location.search)) return;
  const band = document.querySelector(".band");
  if (!band) return;
  band.style.outline = "1px dashed rgba(34,211,238,.6)";

  const box = document.createElement("div");
  box.style.cssText = "position:fixed;bottom:12px;left:12px;z-index:99999;background:#0a0a0f;border:1px solid rgba(34,211,238,.4);padding:8px 10px;font:11px/1.5 ui-monospace,monospace;color:#22d3ee;border-radius:4px";
  const btn = document.createElement("button");
  btn.textContent = "🎯 Κούνησε το BG";
  btn.style.cssText = "display:block;margin-bottom:4px;padding:5px 10px;background:#22d3ee;color:#0a0a0f;border:0;cursor:pointer;font:inherit;font-weight:700";
  const pos = document.createElement("div");
  box.append(btn, pos);
  document.body.appendChild(box);

  let armed = false, on = false, sx, sy, ox, oy;
  const show = () => { pos.textContent = "BG position: " + getComputedStyle(band).backgroundPosition + (armed ? "  ← σύρε το band" : ""); };
  show();

  btn.onclick = () => {
    armed = !armed;
    btn.textContent = armed ? "⏹ Τέλος (BG κλείδωσε)" : "🎯 Κούνησε το BG";
    band.style.cursor = armed ? "move" : "default";
    show();
  };

  document.addEventListener("pointerdown", e => {
    if (!armed) return;
    const r = band.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    on = true; sx = e.clientX; sy = e.clientY;
    const m = (getComputedStyle(band).backgroundPosition || "50% 50%").split(/\s+/);
    ox = parseFloat(m[0]) || 0; oy = parseFloat(m[1]) || parseFloat(m[0]) || 0;
    e.preventDefault();
  });
  document.addEventListener("pointermove", e => {
    if (!on) return;
    const r = band.getBoundingClientRect();
    const val = ((ox + (e.clientX - sx) / r.width * 100).toFixed(1)) + "% " + ((oy + (e.clientY - sy) / r.height * 100).toFixed(1)) + "%";
    band.style.setProperty("background-position", val, "important");
    show();
  });
  const up = () => { on = false; show(); };
  document.addEventListener("pointerup", up);
  document.addEventListener("pointercancel", up);
})();
