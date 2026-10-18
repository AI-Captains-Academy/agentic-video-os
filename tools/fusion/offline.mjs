// Offline comp check (M3, made a module in M4): evaluate every expression of a comp in a Lua VM (fengari) at sample
// frames and compare the result, as primitives (rects, stroke polylines with their drawn part, texts, ellipses, glows;
// design px), with a JS reference drawing at the same frame. Each JS primitive is matched with the nearest Fusion
// primitive of the same kind and colour. Used by m3-offline.mjs and build-comp.mjs.
import { createRequire } from "node:module";

// ---------- Lua evaluation ----------
let LS, lua, lauxlib, lualib, to_luastring, to_jsstring;
/** Load fengari from FENGARI=<dir with node_modules/fengari>. Returns false when it is not installed. */
export function loadLua(dir = process.env.FENGARI ?? process.env.TMPDIR + "/m2") {
  if (LS) return true;
  try { ({ lua, lauxlib, lualib, to_luastring, to_jsstring } = createRequire(dir + "/")("fengari")); } catch { return false; }
  LS = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(LS);
  return true;
}
const luaQ = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
export function runLua(expr, frame, ctl, texts) {
  const env = `time = ${frame} Ctl = {${Object.entries(ctl).map(([k, v]) => `${k} = ${v}`).join(", ")}} ` +
    Object.entries(texts).map(([t, s]) => `${t} = { StyledText = { Value = ${luaQ(s)} } }`).join(" ") +
    ` function Point(x, y) return {x, y} end function Text(s) return {txt = s} end`;
  const src = `${env} local r = (function() ${expr.replace(/^:\s*/, "")} end)() ` +
    `if type(r) == "table" and r.txt then return "S" .. r.txt elseif type(r) == "table" then return string.format("P%.17g,%.17g", r[1], r[2]) elseif type(r) == "boolean" then return "N" .. (r and 1 or 0) end return string.format("N%.17g", r)`;
  if (lauxlib.luaL_loadstring(LS, to_luastring(src)) !== 0) throw new Error("load: " + to_jsstring(lua.lua_tostring(LS, -1)) + "\n" + expr.slice(0, 400));
  if (lua.lua_pcall(LS, 0, 1, 0) !== 0) throw new Error("run: " + to_jsstring(lua.lua_tostring(LS, -1)) + "\n" + expr.slice(-400));
  const s = to_jsstring(lua.lua_tostring(LS, -1));
  lua.lua_pop(LS, 1);
  return s[0] === "S" ? s.slice(1) : s[0] === "P" ? s.slice(1).split(",").map(Number) : Number(s.slice(1));
}

/** Resolve every input of every tool at a frame. Returns name → { type, inputs: {k: value} }. */
export function resolveTools(tools, frame, ctl) {
  const byName = new Map(tools.map((t) => [t.name, t]));
  const texts = {};
  for (const t of tools) if (t.type === "TextPlus" && t.inputs.StyledText && "value" in t.inputs.StyledText) texts[t.name] = t.inputs.StyledText.value;
  const cache = new Map();
  const get = (tn, k) => {
    const key = tn + "." + k;
    if (cache.has(key)) return cache.get(key);
    const t = byName.get(tn), i = t?.inputs[k];
    let v;
    if (!i) v = tn === "Ctl" ? ctl[k] : undefined;
    else if ("value" in i) v = i.value;
    else if ("link" in i) v = { link: i.link.op };
    else if (i.expr.startsWith(":")) v = runLua(i.expr, frame, ctl, texts);
    else { const m = /^(\w+)\.([\w.]+)$/.exec(i.expr); if (!m) throw new Error("simple expr? " + i.expr); v = m[1] === "Ctl" ? ctl[m[2]] : get(m[1], m[2]); }
    cache.set(key, v);
    return v;
  };
  const out = new Map();
  for (const t of tools) {
    const ins = {};
    for (const k in t.inputs) if (t.inputs[k]) ins[k] = get(t.name, k);
    out.set(t.name, { name: t.name, type: t.type, inputs: ins });
  }
  return out;
}

// ---------- primitives ----------
const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v ?? 0)) * 255).toString(16).padStart(2, "0")).join("");
const num = (v, d) => (typeof v === "number" ? v : d);
const pt = (v, d) => (Array.isArray(v) ? v : d);

/** Image transforms above each tool (Transform tools, applied in order) and the Merge blend that composites it. */
function chains(R) {
  const up = (name, seen = new Set()) => {
    const t = R.get(name);
    if (!t || seen.has(name) || name === "Ctl") return [];
    seen.add(name);
    const ins = Object.values(t.inputs).filter((v) => v && v.link).map((v) => v.link);
    return [name, ...ins.flatMap((n) => up(n, seen))];
  };
  const chain = new Map(), blend = new Map();
  for (const t of R.values()) {
    if (t.type === "Transform" && t.name !== "Xf" && !(R.get(t.inputs.Input?.link)?.type === "Background")) {
      for (const n of up(t.inputs.Input.link)) chain.set(n, [...(chain.get(n) ?? []), t]);
    }
    if (t.type === "Merge" && t.inputs.Foreground?.link && typeof t.inputs.Blend === "number") blend.set(t.inputs.Foreground.link, t.inputs.Blend);
  }
  return { chain, blend };
}
// design px (y down) under a Fusion Transform: p' = P + Δ + S·R(−angle)(p − P)
function applyXf(xf, p) {
  const P = pt(xf.inputs.Pivot, [0.5, 0.5]), Cc = pt(xf.inputs.Center, [0.5, 0.5]), [Sx, Sy] = xfS1(xf), a = (num(xf.inputs.Angle, 0) * Math.PI) / 180;
  const px = P[0] * 1920, py = (1 - P[1]) * 1080, dx = (Cc[0] - 0.5) * 1920, dy = -(Cc[1] - 0.5) * 1080;
  const vx = (p[0] - px) * Sx, vy = (p[1] - py) * Sy, c = Math.cos(-a), s = Math.sin(-a);
  return [px + dx + c * vx - s * vy, py + dy + s * vx + c * vy];
}
const xfAll = (xs, p) => xs.reduce((q, x) => applyXf(x, q), p);
// Transform scale: Size, or XSize / YSize when UseSizeAndAspect = 0 (M2 unfold, scale-x/y)
const xfS1 = (x) => (x.inputs.UseSizeAndAspect === 0 ? [num(x.inputs.XSize, 1), num(x.inputs.YSize, 1)] : [num(x.inputs.Size, 1), num(x.inputs.Size, 1)]);
const xfS = (xs) => xs.reduce((s, x) => { const [a, b] = xfS1(x); return [s[0] * a, s[1] * b]; }, [1, 1]);
const xfScale = (xs) => Math.sqrt(xfS(xs)[0] * xfS(xs)[1]);
const xfAngle = (xs) => xs.reduce((s, x) => s + num(x.inputs.Angle, 0), 0);

export function primitives(R) {
  const { chain } = chains(R), prims = [];
  // consumers: who links to each tool (and through which input)
  const cons = new Map();
  for (const t of R.values()) for (const [k, v] of Object.entries(t.inputs)) if (v && v.link) { if (!cons.has(v.link)) cons.set(v.link, []); cons.get(v.link).push({ t, k }); }
  // composite opacity: the product of Merge blends on the way to the output (only where the tool is the Foreground)
  const pathBlend = (name) => {
    let cur = name, b = 1;
    for (let i = 0; i < 400; i++) {
      const c = (cons.get(cur) ?? []).find((x) => x.t.type !== "sMerge" || true);
      if (!c) break;
      if (c.t.type === "Merge" && c.k === "Foreground") b *= num(c.t.inputs.Blend, 1);
      if (c.t.type === "Merge" && c.k === "EffectMask") break;
      cur = c.t.name;
    }
    return b;
  };
  const srOf = new Map();
  for (const t of R.values()) if (t.type === "sMerge") for (const v of Object.values(t.inputs)) if (v?.link) srOf.set(v.link, t.name);
  const renderOf = new Map();
  for (const t of R.values()) if (t.type === "sRender") renderOf.set(t.inputs.Input?.link, t.name);
  const drawnTool = (name) => (cons.get(name) ?? []).some((c) => c.t.type === "Merge" || c.t.type === "Transform" || c.t.type === "sMerge");
  for (const t of R.values()) {
    const I = t.inputs, xs = chain.get(t.name) ?? [];
    if (["sRectangle", "sEllipse", "sPolygon"].includes(t.type)) {
      const sr = renderOf.get(srOf.get(t.name));
      const op = num(I.Opacity, 1) * (sr ? pathBlend(sr) : 1);
      const col = hex(num(I.Red, 0), num(I.Green, 0), num(I.Blue, 0)), stroke = I.Solid === 0;
      if (op <= 0.003) continue;
      const S = xfScale(xs);
      if (t.type === "sPolygon") {
        const pts = I.Polyline.body.Points.map((p) => xfAll(xs, [p.body.X * 1920 + 960, -p.body.Y * 1920 + 540]));
        const wl = num(I.WriteLength, 1), w = num(I.BorderWidth, 0) * 1920 * S;
        if (wl <= 0 || (stroke && arcLen(pts) * wl < 0.01)) continue;
        // a butt-capped horizontal 2-point stroke is a rect (the ports draw strike-throughs as rects)
        if (stroke && pts.length === 2 && Math.abs(pts[0][1] - pts[1][1]) < 1e-6 && !I.CapStyle) {
          const x1 = pts[0][0] + (pts[1][0] - pts[0][0]) * Math.min(1, wl);
          prims.push({ k: "rect", col, op, cx: (pts[0][0] + x1) / 2, cy: pts[0][1], w: Math.abs(x1 - pts[0][0]), h: w, ang: 0 });
          continue;
        }
        // the generic translator drops fills under 1 px² (invisible); do the same here
        if (!stroke) { let a = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }); if (Math.abs(a / 2) <= 1) continue; }
        prims.push({ k: stroke ? "line" : "poly", col, op, wl, pts, w });
      } else {
        const c = xfAll(xs, [num(I["Translate.X"], 0) * 1920 + 960, -num(I["Translate.Y"], 0) * 1920 + 540]), [SX, SY] = xfS(xs);
        const w = num(I.Width, 0) * 1920 * SX, h = num(I.Height, 0) * 1920 * SY;
        if (w <= 1e-3) continue;
        prims.push({ k: (t.type === "sRectangle" ? "rect" : "ell") + (stroke ? "-line" : ""), col, op, cx: c[0], cy: c[1], w, h, ang: num(I.Angle, 0) + xfAngle(xs) });
      }
    } else if (t.type === "TextPlus") {
      const op = num(I.Opacity1, 1) * pathBlend(t.name);
      if (op <= 0.003 || !I.StyledText || !drawnTool(t.name)) continue; // aux texts are not drawn
      const c = xfAll(xs, [pt(I.Center, [0.5, 0.5])[0] * 1920, (1 - pt(I.Center, [0.5, 0.5])[1]) * 1080]);
      prims.push({ k: "text", col: hex(I.Red1, I.Green1, I.Blue1), op, s: I.StyledText, x: c[0], y: c[1], anchor: I.HorizontalLeftCenterRight ?? 0, size: num(I.Size, 0) * xfScale(xs), ang: num(I.AngleZ, 0) + xfAngle(xs) });
    } else if (t.type === "Background" && I.Type) {
      const xf = (cons.get(t.name) ?? []).find((c) => c.t.type === "Transform")?.t;
      const s = pt(I.Start), e = pt(I.End), stops = I.Gradient.body.Colors["[0]"];
      const op = stops[3] * (xf ? pathBlend(xf.name) : 1);
      if (op <= 0.003) continue;
      const xs2 = xf ? chain.get(xf.name) ?? [] : [];
      const [GX, GY] = xfS(xs2), c = xfAll(xs2, [s[0] * 1920, (1 - s[1]) * 1080]), r0 = (e[0] - s[0]) * 1920;
      const [OX, OY] = xf?.inputs.UseSizeAndAspect === 0 ? [num(xf.inputs.XSize, 1), num(xf.inputs.YSize, 1)] : [1, num(xf?.inputs.Aspect, 1)];
      prims.push({ k: "glow", col: hex(stops[0] / stops[3], stops[1] / stops[3], stops[2] / stops[3]), op, cx: c[0], cy: c[1], w: r0 * OX * GX, h: r0 * OY * GY });
    }
  }
  return prims;
}

// ---------- compare ----------
const arcLen = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
function drawn(p) { // the drawn part of a stroke: start, end point (at wl), drawn length
  const L = arcLen(p.pts), target = L * Math.min(1, p.wl);
  let acc = 0;
  for (let i = 1; i < p.pts.length; i++) {
    const a = p.pts[i - 1], b = p.pts[i], s = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (acc + s >= target - 1e-9) { const u = s ? (target - acc) / s : 0; return { a: p.pts[0], b: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], L: target }; }
    acc += s;
  }
  return { a: p.pts[0], b: p.pts[p.pts.length - 1], L };
}
function diff(js, fu) {
  if (js.k === "text") return { pos: Math.hypot(js.x - fu.x, js.y - fu.y), size: Math.abs(js.size / fu.size - 1) * 100, op: Math.abs(js.op - fu.op), txt: js.s === fu.s ? 0 : 1 };
  if (js.k === "line" || js.k === "poly") {
    const a = drawn(js), b = drawn(fu);
    return { pos: Math.max(Math.hypot(a.a[0] - b.a[0], a.a[1] - b.a[1]), Math.hypot(a.b[0] - b.b[0], a.b[1] - b.b[1])), len: Math.abs(a.L - b.L), w: Math.abs(js.w - fu.w), op: Math.abs(js.op - fu.op) };
  }
  return { pos: Math.hypot(js.cx - fu.cx, js.cy - fu.cy), size: Math.max(Math.abs(js.w - fu.w), Math.abs(js.h - fu.h)), op: Math.abs(js.op - fu.op), ang: Math.abs(((js.ang ?? 0) - (fu.ang ?? 0) + 540) % 360 - 180) };
}
const score = (d) => (d.pos ?? 0) + (d.size ?? 0) + (d.len ?? 0) + 50 * (d.op ?? 0) + 100 * (d.txt ?? 0);

export function compare(jsP, fuP) {
  const res = { worst: {}, unmatchedJs: [], unmatchedFu: [] }, used = new Set();
  for (const j of jsP) {
    let best = null, bs = Infinity;
    fuP.forEach((f, i) => { if (used.has(i) || f.k !== j.k || f.col !== j.col) return; const s = score(diff(j, f)); if (s < bs) { bs = s; best = i; } });
    if (best == null || bs > 400) { res.unmatchedJs.push(j); continue; }
    used.add(best);
    const d = diff(j, fuP[best]);
    for (const [k, v] of Object.entries(d)) { const key = `${j.k} ${k}`; if (!(key in res.worst) || v > res.worst[key].v) res.worst[key] = { v, what: j.s ?? j.col }; }
  }
  fuP.forEach((f, i) => { if (!used.has(i)) res.unmatchedFu.push(f); });
  return res;
}


export const LIM = { pos: 0.6, size: 0.6, len: 1, op: 0.011, txt: 0, ang: 0.05, w: 0.05 };

/**
 * Check one comp offline: every expression evaluated in Lua at each sample frame, as primitives, against the JS
 * reference drawing at the same frame (jsAt(f) → a kit drawing with no ports and no lives left).
 *   group: toFusion(...).group · set: published id → value (live-edit runs) · F: BK.fusion
 * Returns { ok, worst: { "<kind> <metric>": { v, f, what } }, fails, miss }.
 */
export function checkComp({ F, group, jsAt, sample, set = {}, duration, lim = LIM }) {
  const ctlTool = group.tools.find((t) => t.name === "Ctl");
  const ctl = Object.fromEntries(Object.entries(ctlTool.userControls).map(([k, v]) => [k, v.default]));
  const tools = structuredClone(group.tools);
  for (const [k, v] of Object.entries(set)) {
    const p = group.published.find((x) => x.id === k);
    if (!p) throw new Error(`no published ${k}`);
    if (p.op === "Ctl") ctl[k] = v; else tools.find((t) => t.name === p.op).inputs[p.src] = { value: v };
  }
  const worst = {}, miss = [];
  for (const f of sample) {
    const fu = primitives(resolveTools(tools, f, ctl));
    const js = F.translate(jsAt(f), { frame: { duration } });
    const jsP = primitives(resolveTools(F.stack(js.layers, "Ctl", { duration }).tools.concat([{ name: "Ctl", type: "Background", inputs: {} }]), f, ctl));
    const c = compare(jsP, fu);
    for (const [k, v] of Object.entries(c.worst)) if (!(k in worst) || v.v > worst[k].v) worst[k] = { ...v, f };
    if (c.unmatchedJs.length || c.unmatchedFu.length) miss.push(`f${f}: js-only ${c.unmatchedJs.map((p) => p.k + (p.s ? `"${p.s}"` : "") + p.col).join(" ")} | fusion-only ${c.unmatchedFu.map((p) => p.k + (p.s ? `"${p.s}"` : "") + p.col).join(" ")}`);
  }
  const fails = Object.entries(worst).filter(([k, v]) => v.v > lim[k.split(" ")[1]]).map(([k, v]) => ({ k, ...v }));
  return { ok: !fails.length && !miss.length, worst, fails, miss };
}
