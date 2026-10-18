// fusion/setting.ts — write Fusion "setting" text (the Lua-table format of .comp and .setting files).
//
// A value is a number, string, boolean, array, plain object (a table with keys), or one of the
// wrappers below: lua.typed("Input", {...}) → `Input { ... }`, lua.ordered({...}) → `ordered() { ... }`,
// lua.raw("...") → written as is. Object key order is kept (Fusion reads `Tools` in file order).

export type LuaVal = number | string | boolean | LuaVal[] | LuaTable | LuaTyped | LuaOrdered | LuaRaw | undefined | null;
export type LuaTable = { [k: string]: LuaVal };
export type LuaTyped = { __lua: "typed"; type: string; body: LuaTable | LuaVal[] };
export type LuaOrdered = { __lua: "ordered"; body: LuaTable };
export type LuaRaw = { __lua: "raw"; text: string };

export const lua = {
  typed: (type: string, body: LuaTable | LuaVal[] = {}): LuaTyped => ({ __lua: "typed", type, body }),
  ordered: (body: LuaTable): LuaOrdered => ({ __lua: "ordered", body }),
  raw: (text: string): LuaRaw => ({ __lua: "raw", text }),
  /** FuID { "Name" } — enum values such as Background Type or gamut names. */
  fuid: (id: string): LuaTyped => ({ __lua: "typed", type: "FuID", body: [id] }),
};

const isWrap = (v: unknown): v is LuaTyped | LuaOrdered | LuaRaw => typeof v === "object" && v !== null && "__lua" in v;

/** Number → short, exact-enough Lua literal. 12 significant digits, no "-0", no NaN. */
export function luaNum(n: number): string {
  if (!Number.isFinite(n)) throw new Error(`fusion: non-finite number ${n}`);
  if (Object.is(n, -0) || Math.abs(n) < 1e-12) return "0";
  if (Number.isInteger(n)) return String(n);
  return String(+n.toPrecision(12));
}

/** String → Lua double-quoted literal. */
export const luaStr = (s: string): string =>
  '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + '"';

const keyOf = (k: string): string => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : /^\[\d+\]$/.test(k) ? k : `[${luaStr(k)}]`);

function body(entries: string[], ind: string, inline: boolean): string {
  if (!entries.length) return "{ }";
  if (inline) return "{ " + entries.join(", ") + " }";
  return "{\n" + entries.map((e) => ind + "\t" + e + ",").join("\n") + "\n" + ind + "}";
}

const simple = (v: LuaVal): boolean => v == null || typeof v !== "object" || (Array.isArray(v) && v.every((x) => typeof x !== "object" || x == null));

/** Serialize one value. ind = the current indent (tabs). */
export function toLua(v: LuaVal, ind = ""): string {
  if (v == null) return "nil";
  if (typeof v === "number") return luaNum(v);
  if (typeof v === "string") return luaStr(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v)) {
    const inline = v.every(simple) && v.length <= 8;
    return body(v.map((x) => toLua(x, ind + "\t")), ind, inline);
  }
  if (isWrap(v)) {
    if (v.__lua === "raw") return v.text;
    if (v.__lua === "ordered") return "ordered() " + toLua(v.body, ind);
    const b = v.body, pre = v.type ? v.type + " " : "";
    // Small leaf tables (Input { Value = 1 }) stay on one line, like Resolve's own export.
    if (!Array.isArray(b) && Object.values(b).every(simple) && Object.keys(b).length <= (v.type ? 3 : 8)) {
      const es = Object.entries(b).filter(([, x]) => x !== undefined).map(([k, x]) => `${keyOf(k)} = ${toLua(x, ind)}`);
      return pre + body(es, ind, true);
    }
    return pre + toLua(b as LuaVal, ind);
  }
  const es = Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${keyOf(k)} = ${toLua(x, ind + "\t")}`);
  return body(es, ind, false);
}
