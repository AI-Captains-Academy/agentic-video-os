import { Config } from "@remotion/cli/config";

// Transparent overlay track — we need real alpha, so PNG-sequence or ProRes 4444.
// render.sh selects the codec; these are safe defaults.
Config.setVideoImageFormat("png");
Config.setPixelFormat("yuva444p10le"); // alpha-capable (ProRes 4444 path)
Config.setCodec("prores");
Config.setProResProfile("4444"); // 4444 carries the alpha channel
Config.overrideWebpackConfig((c) => c);
