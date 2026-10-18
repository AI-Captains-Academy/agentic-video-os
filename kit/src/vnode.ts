// vnode.ts — a tiny framework-free SVG tree. The kit draws INTO this; adapters render it.
//   Remotion:     toReact(tree)          (remotion/src/kit/react.tsx)
//   HyperFrames:  el.innerHTML = toSVG(tree)
// Keeping the drawing code framework-free is what lets scenes and transitions look
// identical in both renderers.

export type Attrs = Record<string, string | number | undefined | null | false>;
export type VNode = { tag: string; attrs: Attrs; kids: (VNode | string)[] };

export const h = (tag: string, attrs: Attrs = {}, ...kids: (VNode | string | null | undefined | false | (VNode | string | null | undefined | false)[])[]): VNode => ({
  tag,
  attrs,
  kids: kids.flat().filter((k): k is VNode | string => k != null && k !== false),
});

/** A group with an optional transform/opacity. */
export const g = (attrs: Attrs, ...kids: Parameters<typeof h>[2][]): VNode => h("g", attrs, ...kids);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** SVG string (for HyperFrames / innerHTML / node-side previews). */
export function toSVG(n: VNode | string): string {
  if (typeof n === "string") return esc(n);
  let a = "";
  for (const k in n.attrs) {
    const v = n.attrs[k];
    if (v == null || v === false) continue;
    a += ` ${k}="${esc(String(v))}"`;
  }
  return `<${n.tag}${a}>${n.kids.map(toSVG).join("")}</${n.tag}>`;
}

/** Wrap a tree in a root <svg> of a given box (design px). */
export const svgRoot = (w: number, h_: number, ...kids: VNode[]): VNode =>
  h("svg", { xmlns: "http://www.w3.org/2000/svg", width: w, height: h_, viewBox: `0 0 ${w} ${h_}`, overflow: "visible" }, ...kids);

// Attribute names React wants in camelCase. Everything else passes through unchanged.
export const REACT_ATTR: Record<string, string> = {
  "stroke-width": "strokeWidth", "stroke-linecap": "strokeLinecap", "stroke-linejoin": "strokeLinejoin",
  "stroke-dasharray": "strokeDasharray", "stroke-dashoffset": "strokeDashoffset", "stroke-opacity": "strokeOpacity",
  "fill-opacity": "fillOpacity", "stop-color": "stopColor", "stop-opacity": "stopOpacity", "font-family": "fontFamily",
  "font-size": "fontSize", "font-weight": "fontWeight", "text-anchor": "textAnchor", "dominant-baseline": "dominantBaseline",
  "letter-spacing": "letterSpacing", "clip-path": "clipPath", "clip-rule": "clipRule", "fill-rule": "fillRule",
  "gradientUnits": "gradientUnits", "gradientTransform": "gradientTransform", "xlink:href": "xlinkHref",
  "stdDeviation": "stdDeviation", "flood-color": "floodColor", "flood-opacity": "floodOpacity", "mix-blend-mode": "mixBlendMode",
  "paint-order": "paintOrder", "vector-effect": "vectorEffect", "class": "className",
};
