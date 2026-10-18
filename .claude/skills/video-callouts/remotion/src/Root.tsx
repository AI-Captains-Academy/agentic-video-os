import React from "react";
import { Composition, staticFile, continueRender, delayRender } from "remotion";
import { CalloutTrack } from "./CalloutTrack";
import { CalloutTrackSchema } from "./types";

// Load the bundled font TTFs (offline, no CDN) via FontFace before render.
const jetMono500 = staticFile("fonts/JetBrainsMono-500.ttf");
const jetMono700 = staticFile("fonts/JetBrainsMono-700.ttf");
const inter = staticFile("fonts/Inter-Variable.ttf");

const useBundledFonts = () => {
  const [handle] = React.useState(() => delayRender("load-fonts"));
  React.useEffect(() => {
    Promise.all([
      new FontFace("JetBrains Mono", `url(${jetMono500})`, {
        weight: "500",
      }).load(),
      new FontFace("JetBrains Mono", `url(${jetMono700})`, {
        weight: "700",
      }).load(),
      new FontFace("Inter", `url(${inter})`, { weight: "100 900" }).load(),
    ])
      .then((fonts) => {
        fonts.forEach((f) => document.fonts.add(f));
        continueRender(handle);
      })
      .catch(() => continueRender(handle));
  }, [handle]);
};

const Track: React.FC<React.ComponentProps<typeof CalloutTrack>> = (props) => {
  useBundledFonts();
  return <CalloutTrack {...props} />;
};

export const RemotionRoot: React.FC = () => {
  // Duration/props are overridden per-video via CLI --props (durationInFrames
  // is set with `--frames`/composition metadata by render.sh). Default = an
  // ~84s intro (83.52s @30fps ≈ 2506 frames).
  return (
    <Composition
      id="CalloutTrack"
      component={Track}
      durationInFrames={2506}
      fps={30}
      width={3840}
      height={2160}
      schema={CalloutTrackSchema}
      defaultProps={{ cues: [], plans: [], fps: 30 }}
    />
  );
};
