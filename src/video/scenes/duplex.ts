import type { DuplexShot, Storyboard } from "../schema.js";
import type { ShotTiming } from "../timeline.js";
import {
  SHARED_CSS,
  captionMarkup,
  escapeHtml,
  headerMarkup,
  highlightTitle,
} from "../shared.js";

const BAR_HEIGHTS = [26, 48, 68, 40, 80, 56, 72, 34, 62, 30, 50, 24];
const ARROW_SPAN = 700;

const DUPLEX_CSS = `
#root {
  background: var(--coral);
  --dot-color: rgba(11, 18, 38, .11);
  --dot-opacity: .58;
}
.d-head {
  position: absolute;
  left: 158px;
  top: 150px;
  z-index: 20;
}
.d-kicker {
  display: inline-block;
  padding: 8px 20px 11px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--paper);
  font-size: 30px;
  font-weight: 800;
  letter-spacing: .1em;
  line-height: 1.1;
}
.d-title {
  margin-top: 20px;
  color: var(--ink);
  font-size: 120px;
}
.d-title .hl {
  color: var(--ink);
  padding: 0 .02em;
  border-radius: 8px;
  background: linear-gradient(to top, var(--paper) 0, var(--paper) 30%, transparent 30%);
}
.d-stage {
  position: absolute;
  left: 160px;
  top: 350px;
  width: 1600px;
  height: 470px;
  z-index: 10;
}
.d-node {
  position: absolute;
  top: 102px;
  width: 394px;
  height: 330px;
  padding: 26px 28px 28px;
  border: 7px solid var(--ink);
  border-radius: 44px;
  box-shadow: 16px 18px 0 var(--ink);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  transform-origin: 50% 55%;
  z-index: 4;
}
.d-node.left { left: 0; background: var(--paper); color: var(--ink); }
.d-node.right { left: 1206px; background: var(--ink); color: var(--paper); }
.d-role {
  font-weight: 900;
  letter-spacing: -.045em;
  line-height: 1;
}
.d-node.left .d-role { font-size: 126px; }
.d-node.right .d-role { font-size: 94px; }
.d-note {
  margin-top: 18px;
  font-size: 31px;
  font-weight: 700;
  letter-spacing: .02em;
  line-height: 1.2;
  opacity: .86;
}
.d-node.right .d-note { margin-top: 14px; }
.d-bars {
  height: 86px;
  margin-top: 14px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.d-bar {
  display: block;
  width: 13px;
  border: 3px solid var(--ink);
  border-radius: 999px;
  background: var(--yellow);
  transform-origin: 50% 50%;
}
.d-lanes {
  position: absolute;
  left: 444px;
  top: 138px;
  width: 716px;
  height: 220px;
  z-index: 3;
}
.d-lane {
  position: relative;
  width: ${ARROW_SPAN}px;
  height: 84px;
  margin-left: 8px;
}
.d-lane.top { margin-top: 4px; }
.d-lane.bottom { margin-top: 28px; }
.d-arrow {
  position: absolute;
  left: 0;
  top: 25px;
  width: ${ARROW_SPAN}px;
  height: 32px;
  z-index: 2;
}
.d-arrow .shaft {
  position: absolute;
  top: 0;
  height: 32px;
  border-radius: 999px;
}
.d-arrow .head {
  position: absolute;
  top: -17px;
  width: 0;
  height: 0;
  border-top: 33px solid transparent;
  border-bottom: 33px solid transparent;
}
.d-arrow.right .shaft { left: 0; right: 46px; background: var(--paper); }
.d-arrow.right .head { right: 0; border-left: 56px solid var(--paper); }
.d-arrow.left .shaft { left: 46px; right: 0; background: var(--ink); }
.d-arrow.left .head { left: 0; border-right: 56px solid var(--ink); }
.d-packet {
  position: absolute;
  left: 4px;
  top: 24px;
  width: 34px;
  height: 34px;
  border: 4px solid var(--ink);
  border-radius: 50%;
  z-index: 6;
  opacity: 0;
}
.d-packet.yellow { background: var(--yellow); }
.d-packet.mint { background: var(--mint); }
.d-bubble {
  position: absolute;
  right: -40px;
  top: -46px;
  z-index: 20;
  padding: 12px 24px 16px;
  border: 6px solid var(--ink);
  border-radius: 28px;
  background: var(--yellow);
  color: var(--ink);
  font-size: 38px;
  font-weight: 900;
  line-height: 1.1;
  box-shadow: 8px 10px 0 rgba(11, 18, 38, .95);
  transform-origin: 85% 100%;
  white-space: nowrap;
  opacity: 0;
}
.d-bubble::after {
  content: "";
  position: absolute;
  right: 44px;
  bottom: -25px;
  width: 0;
  height: 0;
  border-top: 25px solid var(--ink);
  border-left: 26px solid transparent;
}
.d-stop {
  position: absolute;
  left: -38px;
  top: -46px;
  z-index: 22;
  width: 128px;
  height: 128px;
  border: 6px solid var(--ink);
  border-radius: 50%;
  background: var(--paper);
  color: var(--ink);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 70px;
  font-weight: 900;
  line-height: 1;
  box-shadow: 8px 10px 0 rgba(11, 18, 38, .95);
  transform-origin: 50% 50%;
  opacity: 0;
}
.d-title, .d-node, .d-bubble, .d-stop, .d-bars, .d-arrow, .d-packet {
  will-change: transform, opacity;
}
.d-title, .d-node, .d-bubble, .d-bars, .d-arrow {
  opacity: 0;
}
`;

export function renderDuplexScene(
  board: Storyboard,
  timing: ShotTiming,
  index: number,
): string {
  const shot = timing.shot as DuplexShot;
  const total = timing.durationSeconds;
  const localAudioStart = timing.audioStartSeconds - timing.startSeconds;
  const interruptAt = Math.max(
    1.42,
    Math.min(
      localAudioStart + timing.audioDurationSeconds * 0.64,
      total - 0.65,
    ),
  );
  const bars = BAR_HEIGHTS.map(
    (height, barIndex) =>
      `<span id="d-bar-${barIndex + 1}" class="d-bar" style="height:${height}px"></span>`,
  ).join("");

  const pulseTimes: number[] = [];
  for (let t = 0.7; t < interruptAt - 0.65; t += 0.5) pulseTimes.push(t);
  const pulseLines: string[] = [];
  for (const [pulseIndex, t] of pulseTimes.entries()) {
    const leftT = t + 0.2;
    pulseLines.push(
      `tl.fromTo("#d-pulse-r-${pulseIndex}", { x: 0, opacity: 0 }, { x: ${ARROW_SPAN - 40}, opacity: 1, duration: 0.4, ease: "power1.inOut" }, ${t.toFixed(3)});`,
      `tl.to("#d-pulse-r-${pulseIndex}", { opacity: 0, duration: 0.08 }, ${(t + 0.4).toFixed(3)});`,
      `tl.fromTo("#d-pulse-l-${pulseIndex}", { x: ${ARROW_SPAN - 40}, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, ease: "power1.inOut" }, ${leftT.toFixed(3)});`,
      `tl.to("#d-pulse-l-${pulseIndex}", { opacity: 0, duration: 0.08 }, ${(leftT + 0.4).toFixed(3)});`,
    );
  }

  const rightPackets = Array.from(
    { length: pulseTimes.length },
    (_, i) => `<div id="d-pulse-r-${i}" class="d-packet yellow"></div>`,
  ).join("");
  const leftPackets = Array.from(
    { length: pulseTimes.length },
    (_, i) => `<div id="d-pulse-l-${i}" class="d-packet mint"></div>`,
  ).join("");

  return `<template>
<style>
${SHARED_CSS}
${DUPLEX_CSS}
</style>
<div id="root" data-composition-id="${shot.id}" data-width="1920" data-height="1080">
  <div class="bg-dots" aria-hidden="true"></div>
  ${headerMarkup(board, shot, index)}

  <div class="d-head">
    <div class="d-kicker">${escapeHtml(shot.kicker)}</div>
    <h1 class="d-title scene-title">${highlightTitle(shot.title, shot.emphasis)}</h1>
  </div>

  <div class="d-stage">
    <div id="d-node-left" class="d-node left">
      <div class="d-role">${escapeHtml(shot.leftLabel)}</div>
      <div class="d-note">${escapeHtml(shot.leftNote)}</div>
      <div id="d-bubble" class="d-bubble">${escapeHtml(shot.interruptLabel)}</div>
    </div>

    <div class="d-lanes" aria-hidden="true">
      <div class="d-lane top">
        <div id="d-arrow-r" class="d-arrow right"><div class="shaft"></div><div class="head"></div></div>
        ${rightPackets}
      </div>
      <div class="d-lane bottom">
        <div id="d-arrow-l" class="d-arrow left"><div class="shaft"></div><div class="head"></div></div>
        ${leftPackets}
      </div>
    </div>

    <div id="d-node-right" class="d-node right">
      <div class="d-role">${escapeHtml(shot.rightLabel)}</div>
      <div class="d-bars">${bars}</div>
      <div class="d-note">${escapeHtml(shot.rightNote)}</div>
      <div id="d-stop" class="d-stop">${escapeHtml(shot.stopLabel)}</div>
    </div>
  </div>

  ${captionMarkup(shot.narration)}
</div>
<script>
  (() => {
    const tl = gsap.timeline({ paused: true });
    tl.fromTo(".d-title", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.42, ease: "power3.out" }, 0.04);
    tl.fromTo("#d-node-left", { opacity: 0, x: -84 }, { opacity: 1, x: 0, duration: 0.48, ease: "back.out(1.3)" }, 0.08);
    tl.fromTo("#d-node-right", { opacity: 0, x: 84 }, { opacity: 1, x: 0, duration: 0.48, ease: "back.out(1.3)" }, 0.18);
    tl.fromTo("#d-arrow-l", { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "power2.out" }, 0.42);
    tl.fromTo("#d-arrow-r", { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "power2.out" }, 0.5);
    tl.fromTo(".d-bars", { opacity: 0 }, { opacity: 1, duration: 0.25, ease: "power2.out" }, 0.38);
    tl.fromTo(".d-bar", { scaleY: 0.1 }, { scaleY: 1, duration: 0.36, stagger: 0.018, ease: "back.out(1.4)" }, 0.4);
    ${pulseLines.join("\n    ")}
    tl.to(".d-arrow.right", { opacity: 0.25, duration: 0.24, ease: "power2.out" }, ${interruptAt.toFixed(3)});
    tl.to(".d-bar", { scaleY: 0.16, opacity: 0.6, duration: 0.24, stagger: 0.012, ease: "power2.out" }, ${interruptAt.toFixed(3)});
    tl.fromTo("#d-bubble", { opacity: 0, y: 34, scale: 0.75 }, { opacity: 1, y: 0, scale: 1, duration: 0.32, ease: "back.out(1.8)" }, ${(interruptAt - 0.02).toFixed(3)});
    tl.fromTo("#d-stop", { opacity: 0, scale: 0.25, rotation: -45 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.36, ease: "back.out(1.9)" }, ${(interruptAt + 0.06).toFixed(3)});
    window.__timelines = window.__timelines || {};
    window.__timelines["${shot.id}"] = tl;
    tl.seek(0);
  })();
</script>
</template>`;
}
