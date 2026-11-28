import React from "react";
import { Composition } from "remotion";
import { WIDTH, HEIGHT } from "./brand";
import { Example, EXAMPLE_FPS, EXAMPLE_FRAMES } from "./Example";
import { Promo60, PROMO60_DEFAULTS, PROMO60_FPS, PROMO60_FRAMES } from "./promo/Promo60";
import { Promo60V2, PROMO60V2_DEFAULTS, PROMO60V2_FPS, PROMO60V2_FRAMES } from "./promo/Promo60V2";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Example" component={Example} durationInFrames={EXAMPLE_FRAMES} fps={EXAMPLE_FPS} width={WIDTH} height={HEIGHT} />
      <Composition id="Promo60" component={Promo60} durationInFrames={PROMO60_FRAMES} fps={PROMO60_FPS} width={WIDTH} height={HEIGHT} defaultProps={PROMO60_DEFAULTS} />
      <Composition id="Promo60V2" component={Promo60V2} durationInFrames={PROMO60V2_FRAMES} fps={PROMO60V2_FPS} width={WIDTH} height={HEIGHT} defaultProps={PROMO60V2_DEFAULTS} />
      {/* Register your compositions here. Width/height/FPS come from src/brand.ts. */}
    </>
  );
};
