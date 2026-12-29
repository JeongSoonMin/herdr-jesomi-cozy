// Jesomi Status Bar — the bottom bar under the terminal sheet. The active
// space (and tab) sits on the left in dim text; the live local clock sits on
// the right as an accent pill. The bar's own background lives on the layout
// node (`statusbar`, chrome_75 / chrome_88), so Settings → Look → Panel
// opacity tints it together with the sidebar and panel.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { checking, fonts, settings, spaces, theme, window } from "herdr";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// The date and clock share one monospace face (and the pill has a fixed
// minimum width) so digit changes like 10 → 11 or 1 → 8 never shift the
// text and the two read as one unit.
const MONO_CANDIDATES = {
  macos: ["SF Mono", "Menlo", "JetBrains Mono", "Monaco", "Courier New"],
  windows: ["Cascadia Mono", "Consolas", "JetBrains Mono", "Courier New"],
  linux: ["JetBrains Mono", "DejaVu Sans Mono", "Ubuntu Mono", "Liberation Mono", "Courier New"],
};

function pickMonoFont() {
  try {
    const available = fonts();
    for (const candidate of MONO_CANDIDATES[window()?.platform ?? "macos"] ?? MONO_CANDIDATES.macos) {
      if (available.includes(candidate)) return candidate;
    }
    const configured = settings().font_family;
    if (typeof configured === "string" && configured) return configured;
  } catch {}
  return null;
}

function withAlpha(hex, alpha) {
  if (typeof hex !== "string" || !hex.startsWith("#")) return hex;
  if (hex.length === 9) return hex.slice(0, 7) + alpha;
  if (hex.length === 7) return hex + alpha;
  return hex;
}

const pad2 = (n) => String(n).padStart(2, "0");

function formatClock(date) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

function formatDate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${WEEKDAYS[date.getDay()]}`;
}

export default class JesomiStatusBar extends View {
  init(_props, cx) {
    this.now = Date.now();
    this.monoFont = pickMonoFont();
    if (!checking()) {
      // Re-render only when the second actually rolls over, and skip ticks
      // while the window is not presented.
      cx.timer.every(1000, (cx) => {
        if (window()?.visible === false) return;
        const now = Date.now();
        if (Math.floor(now / 1000) !== Math.floor(this.now / 1000)) {
          this.now = now;
          cx.notify();
        }
      });
    }
  }

  render() {
    const t = theme();
    const now = new Date(this.now ?? Date.now());
    const time = formatClock(now);
    const date = formatDate(now);

    const space = spaces().find((s) => s.active);
    const tab = space?.tabs?.find((tab) => tab.active);
    const where = tab ? `${space.name} · ${tab.name}` : space?.name;

    return h_flex()
      .id("jesomi-statusbar")
      .size_full()
      .px(12)
      .gap(10)
      .items_center()
      .border_t(1)
      .border_color(withAlpha(t.border, "66"))
      .text_size(12)
      .when(Boolean(where), (el) => el.child(
        div().min_w(0).flex_1().truncate().text_color(t.dim).child(where)))
      .when(!where, (el) => el.child(div().flex_1()))
      .child(h_flex().flex_none().items_center().gap(8)
        .child(div().flex_none().text_size(11.5).text_color(t.muted)
          .when(Boolean(this.monoFont), (el) => el.font_family(this.monoFont))
          .child(date))
        .child(h_flex().flex_none().h(22).min_w(78).px(9).items_center().justify_center().rounded_full()
          .bg(withAlpha(t.accent, "22"))
          .text_size(12).font_semibold().text_color(t.accent)
          .accessibility_label(`Current time ${time}`)
          .tooltip(now.toLocaleString())
          .child(div()
            .when(Boolean(this.monoFont), (el) => el.font_family(this.monoFont))
            .child(time))));
  }
}
