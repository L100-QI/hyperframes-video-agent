import type { CompareShot, Storyboard } from "../schema.js";
import type { ShotTiming } from "../timeline.js";
import {
  PALETTE,
  SHARED_CSS,
  captionMarkup,
  escapeHtml,
  headerMarkup,
} from "../shared.js";

const ONE_WAY_ICON = `<svg viewBox="0 0 340 160" width="340" height="160" aria-hidden="true">
  <rect x="10" y="14" width="132" height="132" rx="22" fill="${PALETTE.paper}" stroke="${PALETTE.ink}" stroke-width="7"/>
  <rect x="34" y="48" width="84" height="11" rx="5.5" fill="${PALETTE.ink}"/>
  <rect x="34" y="74" width="64" height="11" rx="5.5" fill="${PALETTE.ink}"/>
  <rect x="34" y="100" width="82" height="11" rx="5.5" fill="${PALETTE.ink}"/>
  <path d="M170 80 H 268" fill="none" stroke="${PALETTE.coral}" stroke-width="25" stroke-linecap="round"/>
  <path d="M262 44 L320 80 L262 116 Z" fill="${PALETTE.coral}" stroke="${PALETTE.ink}" stroke-width="7" stroke-linejoin="round"/>
</svg>`;

const TWO_WAY_ICON = `<svg viewBox="0 0 340 160" width="340" height="160" aria-hidden="true">
  <path d="M46 48 H 274" fill="none" stroke="${PALETTE.blue}" stroke-width="25" stroke-linecap="round"/>
  <path d="M248 14 L306 48 L248 82 Z" fill="${PALETTE.blue}" stroke="${PALETTE.ink}" stroke-width="7" stroke-linejoin="round"/>
  <path d="M294 112 H 66" fill="none" stroke="${PALETTE.coral}" stroke-width="25" stroke-linecap="round"/>
  <path d="M92 78 L34 112 L92 146 Z" fill="${PALETTE.coral}" stroke="${PALETTE.ink}" stroke-width="7" stroke-linejoin="round"/>
</svg>`;

const COMPARE_CSS = `
#root {
  background: var(--ink);
  --dot-color: rgba(11, 18, 38, .12);
  --dot-opacity: .55;
}
.c-bg-left {
  position: absolute;
  left: 0;
  top: 0;
  width: 50%;
  height: 100%;
  background: var(--yellow);
  z-index: 0;
}
.c-bg-right {
  position: absolute;
  left: 50%;
  top: 0;
  width: 50%;
  height: 100%;
  background: var(--blue);
  z-index: 0;
}
.c-divider {
  position: absolute;
  left: 956px;
  top: 0;
  width: 10px;
  height: 100%;
  background: var(--ink);
  z-index: 1;
}
.c-bg-dots {
  position: absolute;
  inset: 0;
  z-index: 2;
  background-image: radial-gradient(rgba(11, 18, 38, .13) 3px, transparent 3.6px);
  background-size: 38px 38px;
  opacity: .6;
}
.c-kicker {
  position: absolute;
  left: 0;
  right: 0;
  top: 140px;
  z-index: 20;
  text-align: center;
}
.c-kicker span {
  display: inline-block;
  padding: 8px 24px 10px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--yellow);
  font-size: 31px;
  font-weight: 800;
  letter-spacing: .1em;
  line-height: 1.1;
}
.c-stage {
  position: absolute;
  left: 160px;
  top: 224px;
  width: 1600px;
  height: 580px;
  z-index: 10;
}
.c-card {
  position: absolute;
  top: 20px;
  width: 700px;
  height: 540px;
  padding: 82px 32px 26px;
  border: 7px solid var(--ink);
  border-radius: 46px;
  background: var(--paper);
  color: var(--ink);
  box-shadow: 18px 22px 0 var(--ink);
  display: flex;
  flex-direction: column;
  align-items: center;
  z-index: 5;
  transform-origin: 50% 55%;
  opacity: 0;
}
.c-card.left { left: 0; }
.c-card.right { left: 900px; }
.c-card-label {
  position: absolute;
  left: 30px;
  top: 28px;
  padding: 8px 18px 10px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--paper);
  font-size: 31px;
  font-weight: 800;
  line-height: 1.1;
}
.c-card.right .c-card-label { background: var(--blue); }
.c-role {
  color: var(--ink);
  font-size: 132px;
  font-weight: 900;
  letter-spacing: -.06em;
  line-height: 1;
}
.c-note {
  margin-top: 12px;
  color: var(--ink);
  font-size: 34px;
  font-weight: 700;
  letter-spacing: .01em;
  line-height: 1.2;
}
.c-icon {
  margin-top: auto;
  margin-bottom: 16px;
}
.c-icon svg { display: block; }
.c-center {
  position: absolute;
  left: calc(50% - 102px);
  top: 190px;
  width: 204px;
  height: 204px;
  border: 8px solid var(--paper);
  border-radius: 50%;
  background: var(--ink);
  color: var(--yellow);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  line-height: 1;
  box-shadow: 10px 14px 0 rgba(11, 18, 38, .95);
  transform-origin: 50% 50%;
  z-index: 30;
  opacity: 0;
}
.c-center.one { font-size: 148px; }
.c-center.two { font-size: 88px; letter-spacing: -.05em; }
.c-card, .c-center {
  will-change: transform, opacity;
}
`;

export function renderCompareScene(
  board: Storyboard,
  timing: ShotTiming,
  index: number,
): string {
  const shot = timing.shot as CompareShot;
  const centerLength = [...shot.centerLabel].length;
  return `<template>
<style>
${SHARED_CSS}
${COMPARE_CSS}
</style>
<div id="root" data-composition-id="${shot.id}" data-width="1920" data-height="1080">
  <div class="c-bg-left" aria-hidden="true"></div>
  <div class="c-bg-right" aria-hidden="true"></div>
  <div class="c-divider" aria-hidden="true"></div>
  <div class="c-bg-dots" aria-hidden="true"></div>
  ${headerMarkup(board, shot, index)}

  <div class="c-kicker"><span>${escapeHtml(shot.kicker)}</span></div>

  <div class="c-stage">
    <div id="c-card-left" class="c-card left">
      <div class="c-card-label">${escapeHtml(shot.left.label)}</div>
      <div class="c-role">${escapeHtml(shot.left.role)}</div>
      <div class="c-note">${escapeHtml(shot.left.note)}</div>
      <div class="c-icon">${ONE_WAY_ICON}</div>
    </div>
    <div id="c-card-right" class="c-card right">
      <div class="c-card-label">${escapeHtml(shot.right.label)}</div>
      <div class="c-role">${escapeHtml(shot.right.role)}</div>
      <div class="c-note">${escapeHtml(shot.right.note)}</div>
      <div class="c-icon">${TWO_WAY_ICON}</div>
    </div>
    <div id="c-center" class="c-center ${centerLength === 1 ? "one" : "two"}">${escapeHtml(shot.centerLabel)}</div>
  </div>

  ${captionMarkup(shot.narration)}
</div>
<script>
  (() => {
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#c-card-left", { opacity: 0, x: -96, rotation: -2 }, { opacity: 1, x: 0, rotation: 0, duration: 0.5, ease: "back.out(1.25)" }, 0.08);
    tl.fromTo("#c-card-right", { opacity: 0, x: 96, rotation: 2 }, { opacity: 1, x: 0, rotation: 0, duration: 0.5, ease: "back.out(1.25)" }, 0.18);
    tl.fromTo("#c-center", { opacity: 0, scale: 0.25, rotation: -28 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.42, ease: "back.out(1.75)" }, 0.68);
    window.__timelines = window.__timelines || {};
    window.__timelines["${shot.id}"] = tl;
    tl.seek(0);
  })();
</script>
</template>`;
}
