// Title Case for every on-screen title and subtitle (house style): capitalize the first letter of
// every word, including short words and each part of a hyphenated word ("A Step-By-Step FAQ For You.").
// Other letters are left alone, so acronyms (FAQ, API) survive. Tokens that look like code are left as they are:
// channel names (#team), paths (a/b), file names and versions (x.json, 0.7d), and snake_case.
// Do not use it for body copy, chat messages, or labels inside running text.
export function titleCase(s: string): string {
  return s.split(/(\s+)/).map((tok) => {
    if (/^\s+$/.test(tok) || tok.startsWith("#") || tok.includes("/") || tok.includes("_") || /\w\.\w/.test(tok)) return tok;
    return tok.split("-").map((part) => part.replace(/[A-Za-z]/, (ch) => ch.toUpperCase())).join("-");
  }).join("");
}
