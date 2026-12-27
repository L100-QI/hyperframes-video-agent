import type { Storyboard, StoryboardShot } from "./schema.js";

export const PALETTE = {
  ink: "#0B1226",
  paper: "#FFF8E8",
  yellow: "#FFD43B",
  blue: "#155EEF",
  coral: "#FF5A43",
  mint: "#7EF0C8",
} as const;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function highlightTitle(title: string, emphasis?: string): string {
  const full = escapeHtml(title);
  if (!emphasis) return full;
  const needle = escapeHtml(emphasis);
  const index = full.indexOf(needle);
  if (index === -1) return full;
  return `${full.slice(0, index)}<span class="hl">${needle}</span>${full.slice(index + needle.length)}`;
}

export function captionMarkup(narration: string): string {
  const length = [...narration].length;
  const size = length <= 26 ? 48 : length <= 32 ? 44 : length <= 38 ? 40 : 36;
  return `<div class="caption cap-${size}">${escapeHtml(narration)}</div>`;
}

export function headerMarkup(
  board: Storyboard,
  shot: StoryboardShot,
  index: number,
): string {
  const current = String(index + 1).padStart(2, "0");
  return [
    `<div class="series"><span class="series-dot"></span><span>${escapeHtml(board.series)}</span></div>`,
    `<div class="counter"><b>${current}</b><span class="counter-sep"></span><span>04</span></div>`,
  ].join("\n");
}

export const SHARED_CSS = `
* { box-sizing: border-box; }
#root {
  --ink: ${PALETTE.ink};
  --paper: ${PALETTE.paper};
  --yellow: ${PALETTE.yellow};
  --blue: ${PALETTE.blue};
  --coral: ${PALETTE.coral};
  --mint: ${PALETTE.mint};
  position: absolute;
  inset: 0;
  overflow: hidden;
  color: var(--ink);
  font-family: "Noto Sans SC Variable", "Noto Sans SC", sans-serif;
  font-synthesis: none;
  text-rendering: geometricPrecision;
}
.stage, .stage * { position: absolute; }
.bg-dots {
  inset: 0;
  background-image: radial-gradient(var(--dot-color) 3px, transparent 3.6px);
  background-size: 38px 38px;
  opacity: var(--dot-opacity, .5);
}
.series {
  position: absolute;
  left: 92px;
  top: 52px;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 68px;
  padding: 0 26px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--paper);
  font-size: 28px;
  font-weight: 800;
  letter-spacing: .04em;
}
.series-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--yellow);
}
.counter {
  position: absolute;
  right: 92px;
  top: 52px;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 68px;
  padding: 0 24px;
  border: 4px solid var(--ink);
  border-radius: 999px;
  background: var(--paper);
  color: var(--ink);
  font-size: 28px;
  font-weight: 800;
  line-height: 1;
}
.counter b {
  font-size: 38px;
  font-weight: 900;
  letter-spacing: -.02em;
}
.counter-sep {
  width: 4px;
  height: 24px;
  border-radius: 2px;
  background: var(--ink);
  opacity: .35;
}
.caption {
  position: absolute;
  left: 210px;
  right: 210px;
  bottom: 78px;
  z-index: 50;
  min-height: 96px;
  padding: 24px 58px 25px 72px;
  border-radius: 28px;
  background: var(--ink);
  color: var(--paper);
  font-weight: 700;
  line-height: 1.32;
  letter-spacing: .01em;
  text-align: center;
  box-shadow: 0 8px 0 rgba(4, 8, 18, .22);
}
.caption::before {
  content: "";
  position: absolute;
  left: 26px;
  top: 50%;
  width: 10px;
  height: 54px;
  margin-top: -27px;
  border-radius: 6px;
  background: var(--yellow);
}
.caption::after {
  content: "";
  position: absolute;
  right: 22px;
  top: 50%;
  width: 12px;
  height: 12px;
  margin-top: -6px;
  border-radius: 50%;
  background: var(--coral);
}
.cap-48 { font-size: 48px; }
.cap-44 { font-size: 44px; }
.cap-40 { font-size: 40px; }
.cap-36 { font-size: 36px; }
.hl { color: var(--coral); }
.kicker {
  font-size: 31px;
  font-weight: 800;
  letter-spacing: .1em;
  line-height: 1.1;
}
.scene-title {
  margin: 0;
  font-weight: 900;
  line-height: .98;
  letter-spacing: -.055em;
}
`;
