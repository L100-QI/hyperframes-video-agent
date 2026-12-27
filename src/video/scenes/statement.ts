import type { StatementShot } from "../schema.js";
import type { ShotTiming } from "../timeline.js";
import {
  SHARED_CSS,
  captionMarkup,
  escapeHtml,
  headerMarkup,
} from "../shared.js";
import type { Storyboard } from "../schema.js";

const BAR_HEIGHTS = [92, 148, 214, 122, 256, 184, 300, 226, 270, 156, 208, 108];

function punchSize(length: number): number {
  if (length <= 1) return 300;
  if (length === 2) return 262;
  if (length === 3) return 214;
  return 178;
}

export function renderStatementScene(
  board: Storyboard,
  timing: ShotTiming,
  index: number,
): string {
  const shot = timing.shot as StatementShot;
  const total = timing.durationSeconds;
  const sweepStart = Math.max(0.55, Math.min(0.95, total * 0.26));
  const sweepDuration = Math.max(0.35, Math.min(0.65, total * 0.19));
  const barsStart = sweepStart + sweepDuration * 0.42;
  const barsDuration = Math.max(0.25, Math.min(0.55, total * 0.17));
  const pulseStart = barsStart + barsDuration + 0.15;
  const includePulse = pulseStart + 0.58 < total - 0.2;
  const pulseCode = includePulse
    ? [0, 3, 6, 9]
        .map(
          (barIndex, i) =>
            `tl.to("#s1-bar-${barIndex + 1}", { scaleY: 0.58, duration: 0.28, yoyo: true, repeat: 1, ease: "sine.inOut" }, ${pulseStart + i * 0.07});`,
        )
        .join("\n")
    : "";
  const bars = BAR_HEIGHTS.map(
    (height, barIndex) =>
      `<span id="s1-bar-${barIndex + 1}" class="s1-bar" style="height:${height}px"></span>`,
  ).join("");
  const caption = captionMarkup(shot.narration);

  return `<template>
<style>
${SHARED_CSS}
#root {
  background: var(--blue);
  --dot-color: rgba(255, 248, 232, .16);
  --dot-opacity: .58;
}
.s-copy {
  position: absolute;
  left: 156px;
  top: 238px;
  width: 830px;
  z-index: 20;
}
.s-kicker {
  color: var(--yellow);
  font-size: 32px;
  font-weight: 800;
  letter-spacing: .12em;
  line-height: 1.1;
}
.s-lead {
  margin-top: 28px;
  color: var(--paper);
  font-size: 116px;
  font-weight: 900;
  letter-spacing: -.055em;
  line-height: 1;
}
.s-punch {
  display: inline-block;
  position: relative;
  margin-top: 28px;
  margin-left: -4px;
  padding: 0 32px 16px;
  border: 7px solid var(--ink);
  border-radius: 42px;
  background: var(--yellow);
  color: var(--ink);
  font-size: ${punchSize([...shot.punch].length)}px;
  font-weight: 900;
  letter-spacing: -.06em;
  line-height: 1.08;
  box-shadow: 24px 26px 0 var(--ink);
  transform-origin: 30% 55%;
}
.s-motif {
  position: absolute;
  left: 1030px;
  top: 242px;
  width: 770px;
  height: 590px;
  z-index: 10;
}
.s-disc {
  position: absolute;
  left: 454px;
  top: 148px;
  width: 322px;
  height: 322px;
  border: 7px solid var(--ink);
  border-radius: 50%;
  background: var(--yellow);
  transform-origin: 50% 50%;
  z-index: 1;
}
.s-sheet {
  position: absolute;
  left: 0;
  top: 42px;
  width: 416px;
  height: 520px;
  padding: 40px 38px;
  overflow: hidden;
  border: 7px solid var(--ink);
  border-radius: 32px;
  background: var(--paper);
  box-shadow: 22px 22px 0 rgba(11, 18, 38, .94);
  z-index: 3;
  transform-origin: 50% 55%;
}
.s-sheet-label {
  position: relative;
  z-index: 4;
  display: inline-block;
  padding: 8px 18px 10px;
  border: 4px solid var(--ink);
  border-radius: 14px;
  background: var(--blue);
  color: var(--paper);
  font-size: 31px;
  font-weight: 800;
  line-height: 1.15;
}
.s-line {
  position: relative;
  z-index: 2;
  height: 28px;
  margin-top: 32px;
  border-radius: 16px;
  background: var(--ink);
}
.s-line-1 { width: 100%; margin-top: 46px; }
.s-line-2 { width: 88%; }
.s-line-3 { width: 66%; }
.s-line-4 { width: 82%; }
.s-sweep {
  position: absolute;
  left: 0;
  top: -80px;
  width: 116px;
  height: 700px;
  border-radius: 70px;
  background: rgba(255, 212, 59, .9);
  z-index: 3;
}
.s-wave {
  position: absolute;
  left: 432px;
  top: 84px;
  width: 344px;
  height: 480px;
  z-index: 5;
}
.s-wave-label {
  position: absolute;
  left: 30px;
  top: 0;
  z-index: 6;
  padding: 8px 18px 10px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--paper);
  font-size: 30px;
  font-weight: 800;
  line-height: 1.1;
}
.s-bars {
  position: absolute;
  left: 14px;
  bottom: 18px;
  width: 316px;
  height: 340px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 8px;
}
.s1-bar {
  display: block;
  width: 18px;
  border: 5px solid var(--ink);
  border-radius: 999px;
  background: var(--coral);
  transform-origin: 50% 100%;
}
.s-lead, .s-punch, #s1-sheet, #s1-sheet-label, #s1-wave-disc, #s1-wave-label, .s1-bar {
  opacity: 0;
}
</style>
<div id="root" data-composition-id="${shot.id}" data-width="1920" data-height="1080">
  <div class="bg-dots" aria-hidden="true"></div>
  ${headerMarkup(board, shot, index)}

  <div class="s-copy">
    <div class="s-kicker">${escapeHtml(shot.kicker)}</div>
    <div id="s1-lead" class="s-lead">${escapeHtml(shot.lead)}</div>
    <div id="s1-punch" class="s-punch">${escapeHtml(shot.punch)}</div>
  </div>

  <div class="s-motif">
    <div id="s1-wave-disc" class="s-disc" aria-hidden="true"></div>
    <div id="s1-sheet" class="s-sheet">
      <div id="s1-sheet-label" class="s-sheet-label">${escapeHtml(shot.labelA)}</div>
      <div class="s-line s-line-1"></div>
      <div class="s-line s-line-2"></div>
      <div class="s-line s-line-3"></div>
      <div class="s-line s-line-4"></div>
      <div id="s1-sweep" class="s-sweep" data-layout-allow-overflow aria-hidden="true"></div>
    </div>
    <div class="s-wave">
      <div id="s1-wave-label" class="s-wave-label">${escapeHtml(shot.labelB)}</div>
      <div class="s-bars">${bars}</div>
    </div>
  </div>

  ${caption}
</div>
<script>
  (() => {
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#s1-lead", { opacity: 0, y: 54 }, { opacity: 1, y: 0, duration: 0.44, ease: "power3.out" }, 0.04);
    tl.fromTo("#s1-punch", { opacity: 0, scale: 0.78, rotation: -7 }, { opacity: 1, scale: 1, rotation: -2, duration: 0.5, ease: "back.out(1.55)" }, 0.23);
    tl.fromTo("#s1-sheet", { opacity: 0, x: 72, rotation: -8 }, { opacity: 1, x: 0, rotation: -3, duration: 0.5, ease: "power3.out" }, 0.05);
    tl.fromTo("#s1-sheet-label", { opacity: 0, y: -14 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" }, 0.34);
    tl.fromTo("#s1-wave-disc", { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(1.4)" }, 0.16);
    tl.fromTo("#s1-wave-label", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" }, ${sweepStart.toFixed(3)});
    tl.fromTo("#s1-sweep", { x: -180, opacity: 1 }, { x: 450, duration: ${sweepDuration.toFixed(3)}, ease: "power1.inOut" }, ${sweepStart.toFixed(3)});
    tl.to("#s1-sweep", { opacity: 0, duration: 0.12 }, ${(sweepStart + sweepDuration - 0.08).toFixed(3)});
    tl.fromTo(".s1-bar", { scaleY: 0.06, opacity: 0 }, { scaleY: 1, opacity: 1, duration: ${barsDuration.toFixed(3)}, stagger: 0.04, ease: "back.out(1.35)" }, ${barsStart.toFixed(3)});
    ${pulseCode}
    window.__timelines = window.__timelines || {};
    window.__timelines["${shot.id}"] = tl;
    tl.seek(0);
  })();
</script>
</template>`;
}
