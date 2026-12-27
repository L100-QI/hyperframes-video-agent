import type { FlowShot, Storyboard } from "../schema.js";
import type { ShotTiming } from "../timeline.js";
import {
  SHARED_CSS,
  captionMarkup,
  escapeHtml,
  headerMarkup,
  highlightTitle,
} from "../shared.js";

const TONES = ["paper", "coral", "blue", "yellow"] as const;

const FLOW_CSS = `
#root {
  background: var(--paper);
  --dot-color: rgba(11, 18, 38, .11);
  --dot-opacity: .62;
}
.f-head {
  position: absolute;
  left: 158px;
  top: 150px;
  z-index: 20;
}
.f-kicker {
  color: var(--blue);
  font-size: 31px;
  font-weight: 800;
  letter-spacing: .1em;
  line-height: 1.1;
}
.f-title {
  margin-top: 9px;
  color: var(--ink);
  font-size: 120px;
}
.f-title .hl {
  color: #C73522;
}
.f-stage {
  position: absolute;
  left: 160px;
  top: 358px;
  width: 1600px;
  height: 480px;
  z-index: 10;
}
.f-row {
  position: absolute;
  left: 0;
  top: 18px;
  width: 100%;
  height: var(--node-h);
  display: flex;
  align-items: center;
  justify-content: space-between;
  z-index: 5;
}
.f-node {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  height: var(--node-h);
  padding: 28px 32px 30px;
  border: 7px solid var(--ink);
  border-radius: 38px;
  box-shadow: 14px 16px 0 var(--ink);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-between;
  z-index: 4;
  transform-origin: 50% 60%;
}
.f-node[data-tone="paper"] { background: var(--paper); color: var(--ink); }
.f-node[data-tone="coral"] { background: var(--coral); color: var(--ink); }
.f-node[data-tone="blue"] { background: var(--blue); color: var(--paper); }
.f-node[data-tone="yellow"] { background: var(--yellow); color: var(--ink); }
.f-step {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  background: var(--ink);
  color: var(--paper);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34px;
  font-weight: 900;
  letter-spacing: -.02em;
  line-height: 1;
}
.f-node[data-tone="blue"] .f-step { background: var(--paper); color: var(--ink); }
.f-node-label {
  font-weight: 900;
  letter-spacing: -.045em;
  line-height: 1.05;
  white-space: nowrap;
}
.f-row[data-count="2"] .f-node-label { font-size: 64px; }
.f-row[data-count="3"] .f-node-label { font-size: 48px; }
.f-row[data-count="4"] .f-node-label { font-size: 38px; }
.f-arrow {
  position: relative;
  flex: 0 0 var(--arrow-w);
  height: 92px;
  z-index: 3;
}
.f-shaft {
  position: absolute;
  left: 0;
  right: 28px;
  top: 34px;
  height: 24px;
  border-radius: 999px;
  background: var(--ink);
  transform-origin: 0 50%;
}
.f-arrow-head {
  position: absolute;
  right: 0;
  top: 17px;
  width: 0;
  height: 0;
  border-top: 29px solid transparent;
  border-bottom: 29px solid transparent;
  border-left: 46px solid var(--ink);
  opacity: 0;
}
.f-packet {
  position: absolute;
  left: 5px;
  top: 29px;
  width: 34px;
  height: 34px;
  border: 5px solid var(--ink);
  border-radius: 50%;
  background: var(--yellow);
  opacity: 0;
  z-index: 6;
}
.f-forward-tag {
  position: absolute;
  right: 0;
  top: -46px;
  z-index: 9;
  padding: 8px 20px 10px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--paper);
  font-size: 30px;
  font-weight: 800;
  line-height: 1.1;
}
.f-return {
  position: absolute;
  left: 3%;
  right: 3%;
  top: 330px;
  height: 150px;
  z-index: 8;
}
.f-return-line {
  position: absolute;
  left: 44px;
  right: 0;
  top: 54px;
  height: 0;
  border-top: 6px dashed var(--coral);
  transform-origin: 100% 50%;
}
.f-return-head {
  position: absolute;
  left: 0;
  top: 28px;
  width: 0;
  height: 0;
  border-top: 30px solid transparent;
  border-bottom: 30px solid transparent;
  border-right: 48px solid var(--coral);
  opacity: 0;
}
.f-return-label {
  position: absolute;
  left: 0;
  right: 0;
  top: 86px;
  text-align: center;
  color: #C73522;
  font-size: 37px;
  font-weight: 900;
  letter-spacing: .02em;
  line-height: 1.15;
}
.f-return-label span {
  padding: 6px 20px 9px;
  border-radius: 14px;
  background: var(--paper);
}
.f-return-x {
  position: absolute;
  left: 66%;
  top: 0;
  width: 108px;
  height: 108px;
  margin-left: -54px;
  border-radius: 50%;
  background: var(--ink);
  color: var(--coral);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 94px;
  font-weight: 900;
  line-height: 1;
  opacity: 0;
  z-index: 10;
  transform-origin: 50% 50%;
}
.f-title, .f-node, .f-shaft, .f-packet, .f-return-line, .f-return-head, .f-return-label, .f-return-x, .f-forward-tag {
  will-change: transform, opacity;
}
.f-title, .f-node, .f-forward-tag, .f-return-label {
  opacity: 0;
}
`;

export function renderFlowScene(
  board: Storyboard,
  timing: ShotTiming,
  index: number,
): string {
  const shot = timing.shot as FlowShot;
  const count = shot.nodes.length;
  const total = timing.durationSeconds;
  const arrowWidth = count === 2 ? 190 : count === 3 ? 132 : 92;
  const nodeHeight = count === 2 ? 274 : count === 3 ? 260 : 238;
  const arrowAt = (arrowIndex: number): string => {
    const id = `f-arrow-${arrowIndex}`;
    return `
    <div id="${id}" class="f-arrow">
      <div class="f-shaft" id="${id}-shaft"></div>
      <div class="f-arrow-head" id="${id}-head"></div>
      <div class="f-packet" id="${id}-packet"></div>
    </div>`;
  };
  const arrowRow: string[] = [];
  shot.nodes.forEach((_, i) => {
    arrowRow.push(
      `<div class="f-node" data-tone="${TONES[i % TONES.length]}"><div class="f-step">${String(i + 1).padStart(2, "0")}</div><div class="f-node-label">${escapeHtml(shot.nodes[i]!.label)}</div></div>`,
    );
    if (i < count - 1) arrowRow.push(arrowAt(i));
  });

  const forwardEnd = 0.58 + (count - 2) * 0.3 + 0.56;
  const returnStart = Math.min(
    Math.max(forwardEnd + 0.1, 1.2),
    Math.max(1.2, total - 1.15),
  );
  const arrowTweens = Array.from({ length: count - 1 }, (_, i) => {
    const start = 0.58 + i * 0.3;
    const id = `#f-arrow-${i}`;
    return [
      `tl.fromTo("${id}-shaft", { scaleX: 0 }, { scaleX: 1, duration: 0.38, ease: "power2.inOut" }, ${start.toFixed(3)});`,
      `tl.fromTo("${id}-head", { opacity: 0 }, { opacity: 1, duration: 0.1, ease: "power1.out" }, ${(start + 0.3).toFixed(3)});`,
      `tl.fromTo("${id}-packet", { x: 0, opacity: 0 }, { x: ${arrowWidth - 42}, opacity: 1, duration: 0.34, ease: "power1.inOut" }, ${(start + 0.03).toFixed(3)});`,
      `tl.to("${id}-packet", { opacity: 0, duration: 0.1 }, ${(start + 0.37).toFixed(3)});`,
    ].join("\n    ");
  }).join("\n    ");

  return `<template>
<style>
${SHARED_CSS}
${FLOW_CSS}
</style>
<div id="root" data-composition-id="${shot.id}" data-width="1920" data-height="1080">
  <div class="bg-dots" aria-hidden="true"></div>
  ${headerMarkup(board, shot, index)}

  <div class="f-head">
    <div class="f-kicker">${escapeHtml(shot.kicker)}</div>
    <h1 class="f-title scene-title">${highlightTitle(shot.title, shot.emphasis)}</h1>
  </div>

  <div class="f-stage" style="--arrow-w:${arrowWidth}px;--node-h:${nodeHeight}px;">
    <div class="f-forward-tag" data-layout-allow-overflow>${escapeHtml(shot.forwardLabel)}</div>
    <div class="f-row" data-count="${count}">
      ${arrowRow.join("\n      ")}
    </div>
    <div class="f-return">
      <div class="f-return-line" id="f-return-line"></div>
      <div class="f-return-head" id="f-return-head"></div>
      <div class="f-return-x" id="f-return-x">×</div>
      <div class="f-return-label" id="f-return-label"><span>${escapeHtml(shot.returnLabel)}</span></div>
    </div>
  </div>

  ${captionMarkup(shot.narration)}
</div>
<script>
  (() => {
    const tl = gsap.timeline({ paused: true });
    tl.fromTo(".f-title", { opacity: 0, y: 44 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, 0.04);
    tl.fromTo(".f-forward-tag", { opacity: 0, y: -16 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" }, 0.22);
    tl.fromTo(".f-node", { opacity: 0, y: 58 }, { opacity: 1, y: 0, duration: 0.48, stagger: 0.12, ease: "back.out(1.35)" }, 0.12);
    ${arrowTweens}
    tl.fromTo("#f-return-line", { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: "power2.inOut" }, ${returnStart.toFixed(3)});
    tl.fromTo("#f-return-head", { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "power1.out" }, ${(returnStart + 0.36).toFixed(3)});
    tl.fromTo("#f-return-label", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" }, ${(returnStart + 0.28).toFixed(3)});
    tl.fromTo("#f-return-x", { opacity: 0, scale: 0.3, rotation: -90 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.38, ease: "back.out(1.7)" }, ${(returnStart + 0.5).toFixed(3)});
    window.__timelines = window.__timelines || {};
    window.__timelines["${shot.id}"] = tl;
    tl.seek(0);
  })();
</script>
</template>`;
}
