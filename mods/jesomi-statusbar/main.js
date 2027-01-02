// Jesomi Status Bar — the bottom bar under the terminal sheet. The active
// space (and tab) sits on the left in dim text; quick controls (panel opacity
// cycle, terminal opacity cycle, dark/light theme toggle), the clickable date (opens a
// calendar popup), and the live local clock pill sit on the right. The bar's
// own background lives on the layout node (`statusbar`, chrome_75 / chrome_88),
// so Settings → Look → Panel opacity tints it together with the sidebar and
// panel.

import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  appHome,
  checking,
  closeOverlay,
  fonts,
  layout,
  layoutOptions,
  notify,
  openOverlay,
  props,
  readTextFile,
  run,
  settings,
  shared,
  spaces,
  theme,
  themes,
  window,
  writeTextFile,
} from "herdr";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_SHORT = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const ICON_DIR = "mods/jesomi-statusbar/icons";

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

function isLightHex(hex) {
  if (typeof hex !== "string" || !hex.startsWith("#") || hex.length < 7) return false;
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const r = lin(parseInt(hex.slice(1, 3), 16));
  const g = lin(parseInt(hex.slice(3, 5), 16));
  const b = lin(parseInt(hex.slice(5, 7), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5;
}

const pad2 = (n) => String(n).padStart(2, "0");

function formatClock(date) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

function formatDate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${WEEKDAYS[date.getDay()]}`;
}

function formatDateKey(y, m, d) {
  const dow = new Date(y, m, d).getDay();
  return `${y}-${pad2(m + 1)}-${pad2(d)} ${WEEKDAYS[dow]}`;
}

function dayOfYear(y, m, d) {
  // UTC arithmetic: local dates straddle DST transitions (23h/25h days),
  // which skews a millisecond difference.
  return Math.round((Date.UTC(y, m, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
}

function buildCalendarCells(year, month, today) {
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();
  const cells = [];

  for (let i = 0; i < 42; i++) {
    let cellYear = year;
    let cellMonth = month;
    let day = 0;
    let inMonth = true;

    if (i < firstDow) {
      inMonth = false;
      day = daysInPrev - firstDow + i + 1;
      cellMonth -= 1;
      if (cellMonth < 0) {
        cellMonth = 11;
        cellYear -= 1;
      }
    } else if (i >= firstDow + daysInMonth) {
      inMonth = false;
      day = i - firstDow - daysInMonth + 1;
      cellMonth += 1;
      if (cellMonth > 11) {
        cellMonth = 0;
        cellYear += 1;
      }
    } else {
      day = i - firstDow + 1;
    }

    const dow = i % 7;
    const isToday = cellYear === today.year && cellMonth === today.month && day === today.day;
    cells.push({ year: cellYear, month: cellMonth, day, inMonth, isToday, dow });
  }
  return cells;
}

function formatOpacityLabel(choice) {
  if (!choice) return "";
  const v = String(choice.value ?? "");
  if (v === "solid") return "100%";
  if (/^\d+$/.test(v)) return `${v}%`;
  const m = String(choice.label ?? "").match(/(\d+%)/);
  return m ? m[1] : v;
}

function layoutChoiceInfo(tree, key) {
  const opt = tree?.options?.[key];
  if (!opt || opt.kind !== "choice" || !Array.isArray(opt.choices) || opt.choices.length < 2) {
    return null;
  }
  const choices = opt.choices;
  const currentValue = String(layoutOptions()[key] ?? opt.default ?? choices[0].value);
  let idx = choices.findIndex((c) => String(c.value) === currentValue);
  if (idx < 0) idx = 0;
  const current = choices[idx];
  const next = choices[(idx + 1) % choices.length];
  return { current, next, choices };
}

async function updateSettingsJson(updater) {
  if (checking()) return;
  const path = `${appHome()}/settings.json`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await readTextFile(path);
    let data = {};
    if (raw != null && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          data = parsed;
        } else {
          throw new Error("settings.json root is not an object");
        }
      } catch (err) {
        notify({
          title: "Status bar",
          body: `Could not read settings.json: ${err?.message ?? err}`,
          level: "error",
        });
        return;
      }
    }
    const updated = updater(data);
    if (!updated) return;
    const next = JSON.stringify(updated, null, 2) + "\n";
    if (raw === next) return;
    try {
      await writeTextFile(path, next, raw);
      return;
    } catch (err) {
      if (attempt === 1) {
        notify({
          title: "Status bar",
          body: `Could not save settings.json: ${err?.message ?? err}`,
          level: "error",
        });
      }
    }
  }
}

export default class JesomiStatusBar extends View {
  init(_props, cx) {
    this.monoFont = pickMonoFont();
    const p = props() ?? {};

    if (p.popup === "calendar") {
      const now = new Date();
      this.viewYear = now.getFullYear();
      this.viewMonth = now.getMonth();
      this.selected = {
        year: now.getFullYear(),
        month: now.getMonth(),
        day: now.getDate(),
      };
      this.handle = cx.focus_handle();
      if (!checking()) {
        this.handle.focus();
        cx.timer.after(100, () => this.handle?.focus());
      }
      return;
    }

    this.now = Date.now();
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

  close() {
    if (this.handle) {
      this.handle.release();
      this.handle = null;
    }
  }

  shiftMonth(delta, cx) {
    let m = this.viewMonth + delta;
    let y = this.viewYear;
    while (m < 0) {
      m += 12;
      y -= 1;
    }
    while (m > 11) {
      m -= 12;
      y += 1;
    }
    this.viewYear = y;
    this.viewMonth = m;
    cx.notify();
  }

  jumpToday(cx) {
    const now = new Date();
    this.viewYear = now.getFullYear();
    this.viewMonth = now.getMonth();
    this.selected = {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    };
    cx.notify();
  }

  cycleLayoutChoice(cx, key) {
    const name = shared("layout");
    const info = layoutChoiceInfo(layout(), key);
    if (!name || !info) return;
    const nextValue = String(info.next.value);
    cx.spawn(async () => {
      await updateSettingsJson((data) => {
        const layoutsMap = (data.layouts && typeof data.layouts === "object" && !Array.isArray(data.layouts))
          ? { ...data.layouts }
          : {};
        const entry = (layoutsMap[name] && typeof layoutsMap[name] === "object" && !Array.isArray(layoutsMap[name]))
          ? { ...layoutsMap[name] }
          : {};
        entry[key] = nextValue;
        layoutsMap[name] = entry;
        return { ...data, layouts: layoutsMap };
      });
    });
  }

  toggleTheme(cx) {
    const t = theme();
    const tree = layout() ?? {};
    const name = shared("layout");
    const targetAppearance = isLightHex(t.background) ? "dark" : "light";
    const themeSpec = tree.theme;
    const hasPairedTheme = themeSpec && typeof themeSpec === "object" && themeSpec.dark && themeSpec.light;

    // Sync matching wallpaper choice when the active layout offers Day/Night
    // wallpapers and the user hasn't explicitly turned wallpaper off.
    const wallpaperOpt = tree.options?.wallpaper;
    const hasWallpaperChoice = Boolean(
      name
      && wallpaperOpt?.kind === "choice"
      && Array.isArray(wallpaperOpt.choices)
      && wallpaperOpt.choices.some((c) => String(c.value) === targetAppearance)
    );
    const currentWallpaper = hasWallpaperChoice
      ? String(layoutOptions().wallpaper ?? wallpaperOpt.default ?? "")
      : "";
    const syncWallpaper = hasWallpaperChoice && currentWallpaper !== "off";

    if (!hasPairedTheme) {
      const targetLight = targetAppearance === "light";
      const all = themes();
      const preferred = targetLight ? "paper" : "graphite";
      const picked = all.find((item) => item.name === preferred)
        ?? all.find((item) => Boolean(item.light) === targetLight);
      if (picked) {
        run("app.theme", { name: picked.name });
      }
    }

    cx.spawn(async () => {
      await updateSettingsJson((data) => {
        const next = { ...data, appearance: targetAppearance };
        if (syncWallpaper) {
          const layoutsMap = (data.layouts && typeof data.layouts === "object" && !Array.isArray(data.layouts))
            ? { ...data.layouts }
            : {};
          const entry = (layoutsMap[name] && typeof layoutsMap[name] === "object" && !Array.isArray(layoutsMap[name]))
            ? { ...layoutsMap[name] }
            : {};
          entry.wallpaper = targetAppearance;
          layoutsMap[name] = entry;
          next.layouts = layoutsMap;
        }
        return next;
      });
    });
  }

  openCalendar() {
    openOverlay({
      mod: "jesomi-statusbar",
      kind: "popup",
      at: "pointer",
      width: 268,
      height: 304,
      props: { popup: "calendar" },
    });
  }

  renderCalendar(t) {
    const p = props() ?? {};
    const now = new Date();
    const today = {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    };
    const cells = buildCalendarCells(this.viewYear, this.viewMonth, today);
    const weeks = [];
    for (let i = 0; i < 6; i++) {
      weeks.push(cells.slice(i * 7, i * 7 + 7));
    }

    const sel = this.selected ?? today;
    const viewingTodayMonth = this.viewYear === today.year && this.viewMonth === today.month;
    const selectedIsToday = sel.year === today.year && sel.month === today.month && sel.day === today.day;
    const monthLabel = `${MONTHS[this.viewMonth]} ${this.viewYear}`;
    const mono = (el) => (this.monoFont ? el.font_family(this.monoFont) : el);

    const navBtn = (id, icon, tip, onClick) => h_flex()
      .id(id)
      .size(24)
      .flex_none()
      .items_center()
      .justify_center()
      .rounded(6)
      .text_color(t.muted)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(tip)
      .on_click(onClick)
      .child(svg(`${ICON_DIR}/${icon}`).size(14));

    return v_flex()
      .id("jesomi-calendar-popup")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") {
          if (p.overlay) closeOverlay(p.overlay);
          cx.stop_propagation();
        } else if (e.key === "left" || e.key === "arrowleft") {
          this.shiftMonth(-1, cx);
          cx.stop_propagation();
        } else if (e.key === "right" || e.key === "arrowright") {
          this.shiftMonth(1, cx);
          cx.stop_propagation();
        } else if (e.key === "up" || e.key === "arrowup") {
          this.shiftMonth(-12, cx);
          cx.stop_propagation();
        } else if (e.key === "down" || e.key === "arrowdown") {
          this.shiftMonth(12, cx);
          cx.stop_propagation();
        } else if (e.key === "t") {
          this.jumpToday(cx);
          cx.stop_propagation();
        }
      })
      .size_full()
      .p(12)
      .bg(t.popover)
      .text_color(t.foreground)
      .child(
        h_flex()
          .h(26)
          .mb(8)
          .items_center()
          .justify_between()
          .gap(4)
          .child(navBtn("cal-prev", "chevron-left.svg", "Previous month (←)", (_e, cx) => this.shiftMonth(-1, cx)))
          .child(
            div()
              .flex_1()
              .text_center()
              .text_size(13)
              .font_semibold()
              .text_color(t.foreground)
              .child(monthLabel)
          )
          .child(navBtn("cal-next", "chevron-right.svg", "Next month (→)", (_e, cx) => this.shiftMonth(1, cx)))
      )
      .child(
        h_flex()
          .h(20)
          .mb(4)
          .gap(2)
          .items_center()
          .children(
            WEEKDAYS_SHORT.map((label, dow) => div()
              .flex_1()
              .text_center()
              .text_size(10.5)
              .font_semibold()
              .text_color(dow === 0 ? withAlpha(t.blocked, "cc") : dow === 6 ? withAlpha(t.accent, "cc") : t.dim)
              .child(label))
          )
      )
      .child(
        v_flex()
          .flex_1()
          .gap(2)
          .children(
            weeks.map((week, wi) => h_flex()
              .h(28)
              .gap(2)
              .items_center()
              .children(
                week.map((cell, di) => {
                  const isSelected = cell.year === sel.year && cell.month === sel.month && cell.day === sel.day;
                  const textColor = cell.isToday
                    ? t.accent_foreground
                    : !cell.inMonth
                      ? withAlpha(t.dim, "70")
                      : cell.dow === 0
                        ? t.blocked
                        : cell.dow === 6
                          ? t.accent
                          : t.foreground;

                  return h_flex()
                    .id(`cal-d-${wi}-${di}`)
                    .flex_1()
                    .h(28)
                    .items_center()
                    .justify_center()
                    .rounded(7)
                    .cursor_pointer()
                    .when(cell.isToday, (el) => el.bg(t.accent).font_semibold())
                    .when(!cell.isToday && isSelected, (el) => el.bg(t.selected).border(1).border_color(withAlpha(t.accent, "aa")))
                    .when(!cell.isToday && !isSelected, (el) => el.hover((s) => s.bg(t.hover)))
                    .on_click((_e, cx) => {
                      this.selected = { year: cell.year, month: cell.month, day: cell.day };
                      if (!cell.inMonth) {
                        this.viewYear = cell.year;
                        this.viewMonth = cell.month;
                      }
                      cx.notify();
                    })
                    .child(mono(div().text_size(11.5).text_color(textColor)).child(String(cell.day)));
                })
              ))
          )
      )
      .child(
        h_flex()
          .mt(8)
          .pt(8)
          .h(30)
          .border_t(1)
          .border_color(withAlpha(t.border, "66"))
          .items_center()
          .justify_between()
          .gap(8)
          .child(
            mono(div().min_w(0).truncate().text_size(10.5).text_color(t.muted))
              .child(`${formatDateKey(sel.year, sel.month, sel.day)} · D${dayOfYear(sel.year, sel.month, sel.day)}`)
          )
          .child(
            h_flex()
              .id("cal-today")
              .flex_none()
              .h(21)
              .px(8)
              .items_center()
              .justify_center()
              .rounded_full()
              .bg(viewingTodayMonth && selectedIsToday ? withAlpha(t.raised, "aa") : withAlpha(t.accent, "22"))
              .text_size(10.5)
              .font_medium()
              .text_color(viewingTodayMonth && selectedIsToday ? t.dim : t.accent)
              .cursor_pointer()
              .hover((s) => s.bg(withAlpha(t.accent, "33")).text_color(t.accent))
              .tooltip("Jump to today (T)")
              .on_click((_e, cx) => this.jumpToday(cx))
              .child("Today")
          )
      );
  }

  render() {
    const t = theme();
    if (props()?.popup === "calendar") {
      return this.renderCalendar(t);
    }

    const now = new Date(this.now ?? Date.now());
    const time = formatClock(now);
    const date = formatDate(now);

    const space = spaces().find((s) => s.active);
    const tab = space?.tabs?.find((item) => item.active);
    const where = tab ? `${space.name} · ${tab.name}` : space?.name;

    const tree = layout() ?? {};
    const panelOpacityInfo = layoutChoiceInfo(tree, "panel_opacity");
    const terminalOpacityInfo = layoutChoiceInfo(tree, "terminal_opacity");
    const light = isLightHex(t.background);

    const controlBtn = (id, label, tip, onClick, child) => h_flex()
      .id(id)
      .flex_none()
      .h(22)
      .px(6)
      .gap(4)
      .items_center()
      .justify_center()
      .rounded(6)
      .text_size(11)
      .text_color(t.muted)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .accessibility_label(label)
      .tooltip(tip)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(onClick)
      .child(child);

    const opacityBtn = (id, info, key, label, icon) => {
      const curLabel = formatOpacityLabel(info.current);
      const nextLabel = formatOpacityLabel(info.next);
      return h_flex()
        .id(id)
        .flex_none()
        .h(22)
        .px(6)
        .gap(4)
        .items_center()
        .justify_center()
        .rounded(6)
        .text_size(11)
        .text_color(t.muted)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .accessibility_label(`${label} ${curLabel}`)
        .tooltip(`${label}: ${info.current.label ?? curLabel} · Click for ${nextLabel}`)
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => {
          cx.stop_propagation();
          this.cycleLayoutChoice(cx, key);
        })
        .child(svg(`${ICON_DIR}/${icon}`).size(12))
        .child(div()
          .when(Boolean(this.monoFont), (el) => el.font_family(this.monoFont))
          .child(curLabel));
    };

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
      .child(
        h_flex()
          .flex_none()
          .items_center()
          .gap(4)
          .when(Boolean(panelOpacityInfo), (el) => el.child(
            opacityBtn("sb-opacity", panelOpacityInfo, "panel_opacity", "Panel opacity", "layers.svg")
          ))
          .when(Boolean(terminalOpacityInfo), (el) => el.child(
            opacityBtn("sb-terminal-opacity", terminalOpacityInfo, "terminal_opacity", "Terminal opacity", "terminal.svg")
          ))
          .child(
            controlBtn(
              "sb-theme",
              light ? "Light theme" : "Dark theme",
              light ? "Theme: Light · Click for Dark" : "Theme: Dark · Click for Light",
              (_e, cx) => {
                cx.stop_propagation();
                this.toggleTheme(cx);
              },
              svg(`${ICON_DIR}/${light ? "sun.svg" : "moon.svg"}`).size(12.5)
            )
          )
      )
      .child(div().flex_none().w(1).h(12).bg(withAlpha(t.border, "99")))
      .child(
        h_flex()
          .flex_none()
          .items_center()
          .gap(6)
          .child(
            h_flex()
              .id("sb-date")
              .flex_none()
              .h(22)
              .px(6)
              .items_center()
              .justify_center()
              .rounded(6)
              .text_size(11.5)
              .text_color(t.muted)
              .cursor_pointer()
              .hover((s) => s.bg(t.hover).text_color(t.foreground))
              .accessibility_label(`Date ${date}, open calendar`)
              .tooltip("Click to open calendar")
              .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
              .on_click((_e, cx) => {
                cx.stop_propagation();
                this.openCalendar();
              })
              .child(div()
                .when(Boolean(this.monoFont), (el) => el.font_family(this.monoFont))
                .child(date))
          )
          .child(
            h_flex()
              .flex_none()
              .h(22)
              .min_w(78)
              .px(9)
              .items_center()
              .justify_center()
              .rounded_full()
              .bg(withAlpha(t.accent, "22"))
              .text_size(12)
              .font_semibold()
              .text_color(t.accent)
              .accessibility_label(`Current time ${time}`)
              .tooltip(now.toLocaleString())
              .child(div()
                .when(Boolean(this.monoFont), (el) => el.font_family(this.monoFont))
                .child(time))
          )
      );
  }
}
