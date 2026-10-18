// gen_fcpxml.js — build a DaVinci Resolve FCPXML that places each per-callout clip
// on its own lane at its exact timecode (animation baked into each .mov).
// Usage: node gen_fcpxml.js <manifest.json> <media-dir> [seqFrames=2506] > out.fcpxml
//   <media-dir>  absolute path to the folder that will hold the .mov files at edit time.
const fs = require('fs'), path = require('path');
const manifest = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const MEDIA_DIR = process.argv[3];
const SEQ_FRAMES = parseInt(process.argv[4] ?? '2506', 10);
const fdur = '100/3000s';            // 1/30s
const F = n => `${n * 100}/3000s`;   // n frames -> rational seconds at 30fps

let assets = '', clips = '';
manifest.forEach((m, i) => {
  const id = `a${i + 1}`;
  const src = 'file://' + encodeURI(path.join(MEDIA_DIR, m.name + '.mov'));
  assets += `    <asset id="${id}" name="${m.name}" uid="CALLOUT-${String(i + 1).padStart(2, '0')}" start="0s" duration="${F(m.durFrames)}" hasVideo="1" format="r1" videoSources="1">
      <media-rep kind="original-media" src="${src}"/>
    </asset>\n`;
  const lane = (i % 2) + 1; // alternate lanes so overlapping callouts never collide
  clips += `          <video ref="${id}" lane="${lane}" offset="${F(m.inFrame)}" name="${m.name}" start="0s" duration="${F(m.durFrames)}">
            <adjust-transform position="0 0" scale="1 1" anchor="0 0"/>
          </video>\n`;
});

process.stdout.write(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<!--
  Animated callout clips for DaVinci Resolve (transparent ProRes 4444), each placed at its
  exact timecode over a ${SEQ_FRAMES}-frame / 3840x2160 / 30fps timeline. Animation baked in.

  IN RESOLVE: File > Import > Timeline...  (or drag onto the Media Pool). The base track is
  EMPTY on purpose — drop your talking-head edit on V1; the callouts composite over it (alpha,
  no keying). Retime/trim/delete any callout independently. Relink to the .mov files if offline.
-->
<fcpxml version="1.10">
  <resources>
    <format id="r1" name="FFVideoFormat2160p30" frameDuration="${fdur}" width="3840" height="2160" colorSpace="1-1-1 (Rec. 709)"/>
${assets}  </resources>
  <library>
    <event name="Callouts">
      <project name="Callouts">
        <sequence format="r1" duration="${F(SEQ_FRAMES)}" tcStart="0s" tcFormat="NDF">
          <spine>
            <gap name="base (drop the edit here on V1)" offset="0s" start="0s" duration="${F(SEQ_FRAMES)}">
${clips}            </gap>
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`);
