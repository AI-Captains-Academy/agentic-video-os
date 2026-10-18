import { useEffect, useState } from "react";
import { staticFile, delayRender, continueRender } from "remotion";

// Workspace fonts (SIL OFL), bundled in public/fonts/. Inter = text. JetBrains Mono = labels/code.
// Replace with your own brand fonts (drop the files into public/fonts/ and edit the css below).
const css = `
@font-face { font-family: 'Inter'; src: url(${staticFile("fonts/Inter-Regular.ttf")}) format('truetype'); font-weight: 400; font-style: normal; font-display: block; }
@font-face { font-family: 'Inter'; src: url(${staticFile("fonts/Inter-Medium.ttf")}) format('truetype'); font-weight: 500; font-style: normal; font-display: block; }
@font-face { font-family: 'Inter'; src: url(${staticFile("fonts/Inter-SemiBold.ttf")}) format('truetype'); font-weight: 600; font-style: normal; font-display: block; }
@font-face { font-family: 'JetBrains Mono'; src: url(${staticFile("fonts/JetBrainsMono-Regular.ttf")}) format('truetype'); font-weight: 400; font-style: normal; font-display: block; }
@font-face { font-family: 'JetBrains Mono'; src: url(${staticFile("fonts/JetBrainsMono-Medium.ttf")}) format('truetype'); font-weight: 500; font-style: normal; font-display: block; }
`;

export function useBrandFonts() {
  const [handle] = useState(() => delayRender("Loading fonts"));
  useEffect(() => {
    const style = document.createElement("style");
    style.innerHTML = css;
    document.head.appendChild(style);
    Promise.all([
      document.fonts.load("400 40px Inter"),
      document.fonts.load("500 40px Inter"),
      document.fonts.load("600 40px Inter"),
      document.fonts.load("400 40px 'JetBrains Mono'"),
      document.fonts.load("500 40px 'JetBrains Mono'"),
    ])
      .then(() => document.fonts.ready)
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle));
  }, [handle]);
}
