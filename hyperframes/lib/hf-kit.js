/* hf-kit.js — glue between the shared kit (window.BK, lib/bk.js) and the HyperFrames runtime.
 *
 * Load order in a clip's <head>:
 *   <script src="lib/gsap.min.js"></script>
 *   <script src="lib/bk.js"></script>
 *   <script src="lib/hf-kit.js"></script>
 *
 * Then, at the end of <body>:
 *   window.__timelines["main"] = HFK.scene({
 *     id: "main",                 // must equal the root data-composition-id
 *     duration: 12,               // seconds; must equal the root data-duration
 *     sheet: BEATS,               // optional beat sheet (same JSON mix.mjs reads)
 *     manifest: MANIFEST,         // optional sound manifest → preview <audio> cues
 *     render(t) { ...use BK.* and HFK.* to set the DOM for time t... }
 *   });
 *
 * How it works: a paused GSAP timeline holds ONE proxy tween from 0 → duration. HyperFrames seeks
 * that timeline for every frame; the tween's onUpdate calls render(t) with the exact seek time.
 * render(t) must be a pure function of t (no state carried between frames).
 */
(function () {
  const BK = window.BK;
  if (!BK) throw new Error("hf-kit: load lib/bk.js first");

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /** Put kit VNodes into an <svg> element (replaces its content). */
  function svg(el, nodes) {
    if (typeof el === "string") el = $(el);
    if (!el) return;
    const list = (Array.isArray(nodes) ? nodes : [nodes]).filter(Boolean);
    el.innerHTML = list.map((n) => BK.toSVG(n)).join("");
  }

  /** Apply a kit Look to an element (or selector). */
  function look(el, l) {
    if (typeof el === "string") el = $(el);
    BK.apply(el, l);
  }

  /** Set text only when it changes (cheap). */
  function text(el, s) {
    if (typeof el === "string") el = $(el);
    if (el && el.textContent !== s) el.textContent = s;
  }

  /** Split an element's text into word spans once; returns the spans for per-word looks. */
  function splitWords(el) {
    if (typeof el === "string") el = $(el);
    if (!el) return [];
    if (el.dataset.hfkSplit) return $$("span.hfk-w", el);
    const words = el.textContent.split(/(\s+)/);
    el.textContent = "";
    for (const w of words) {
      if (/^\s+$/.test(w)) { el.appendChild(document.createTextNode(w)); continue; }
      const s = document.createElement("span");
      s.className = "hfk-w";
      s.style.display = "inline-block";
      s.textContent = w;
      el.appendChild(s);
    }
    el.dataset.hfkSplit = "1";
    return $$("span.hfk-w", el);
  }

  /**
   * Runtime <audio> injection — NOT mixed by `hyperframes render` (its extractor runs inline scripts
   * only; measured on 0.8.150). Kept for in-browser previews. The real path: tools/beats.mjs writes
   * static tags between <!-- hf-cues:begin --> / <!-- hf-cues:end --> in index.html, and the
   * deliverable mix comes from sound/scripts/mix.mjs.
   */
  function cueAudio(root, sheet, manifest, base) {
    if (!sheet || !manifest) return;
    base = base || "assets/sfx/";
    for (const c of BK.resolveCues(sheet.cues, window.SFX_VARIANTS || {})) {
      const id = c.sfx || c.sting;
      const m = id && manifest[id];
      if (!m) continue;
      const a = document.createElement("audio");
      a.id = "cue-" + c.id.replace(/[^a-zA-Z0-9_-]/g, "-");
      a.src = base + m.file;
      const start = Math.max(0, c.t - (m.hit || 0));
      a.setAttribute("data-start", start.toFixed(3));
      a.setAttribute("data-duration", (m.dur || 1).toFixed(3));
      const vol = Math.pow(10, ((c.gain || 0) + (m.gain || 0)) / 20);
      a.setAttribute("data-volume", Math.min(3.98, vol).toFixed(3));
      root.appendChild(a);
    }
  }

  function scene(o) {
    const root = document.querySelector(`[data-composition-id="${o.id}"]`);
    if (!root) throw new Error(`hf-kit: no root with data-composition-id="${o.id}"`);
    // Audio cues are STATIC <audio> tags written by tools/beats.mjs (HF's audio extractor ignores
    // elements created by external scripts). Runtime injection stays available for previews only.
    if (o.sheet && o.manifest && o.audio === "runtime") cueAudio(root, o.sheet, o.manifest, o.audioBase);
    const tl = gsap.timeline({ paused: true });
    const st = { t: 0 };
    const draw = () => { try { o.render(st.t); } catch (e) { console.error("hf-kit render error at t=" + st.t, e); throw e; } };
    tl.to(st, { t: o.duration, duration: o.duration, ease: "none", onUpdate: draw }, 0);
    // Optional: add native GSAP tweens to the same timeline (for elements render() does NOT touch).
    if (typeof o.build === "function") o.build(tl);
    // Draw frame 0 now so the first paint is correct even before the first seek; redraw once fonts land.
    draw();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    // The CLIP registers the returned timeline itself — HF lint statically looks for the literal
    //   window.__timelines["main"] = HFK.scene({...});
    return tl;
  }

  window.HFK = { scene, svg, look, text, splitWords, cueAudio, $, $$ };
})();
