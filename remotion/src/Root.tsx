import React from "react";
import { Composition } from "remotion";
import { WIDTH, HEIGHT } from "./brand";
import { Example, EXAMPLE_FPS, EXAMPLE_FRAMES } from "./Example";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Example" component={Example} durationInFrames={EXAMPLE_FRAMES} fps={EXAMPLE_FPS} width={WIDTH} height={HEIGHT} />
      {/* Register your compositions here. Width/height/FPS come from src/brand.ts. */}
    </>
  );
};
