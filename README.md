# herdr-jesomi-cozy

A cozy **Jesomi** (Maltipoo puppy) layout and theme pack for [Herdr](https://herdr.dev), featuring day/night watercolor room illustrations, translucent rounded terminal panes, pill-style tabs, and a live agent-reactive **Jesomi Buddy** widget in the sidebar.

![Jesomi Cozy Room](preview.png)

## Quick Install (via Herdr Agent)

Ask your agent inside Herdr:

> Read `~/.config/herdr-app/AGENTS.md`, then add this layout: `herdr.dev/layouts/JeongSoonMin/herdr-jesomi-cozy`

*(Or pass the GitHub repository URL `https://github.com/JeongSoonMin/herdr-jesomi-cozy`.)*

## Manual Installation

Copy the repository folders into `~/.config/herdr-app/` (never overwrite existing personal files if names clash):

1. `layouts/jesomi-cozy.json` & `layouts/jesomi-cozy.png` → `~/.config/herdr-app/layouts/`
2. `themes/jesomi-cozy-dark.json` & `themes/jesomi-cozy-light.json` → `~/.config/herdr-app/themes/`
3. `backgrounds/jesomi-cozy-dark.png` & `backgrounds/jesomi-cozy-light.png` → `~/.config/herdr-app/backgrounds/`
4. `mods/jesomi-buddy/`, `mods/jesomi-tabs/`, `mods/jesomi-pane/`, `mods/jesomi-tree/`, `mods/jesomi-statusbar/`, `mods/files-editor/` → `~/.config/herdr-app/mods/`
5. Verify mods & switch layout:
   ```sh
   herdr-app check ~/.config/herdr-app/mods/jesomi-buddy
   herdr-app check ~/.config/herdr-app/mods/jesomi-tabs
   herdr-app check ~/.config/herdr-app/mods/jesomi-pane
   herdr-app check ~/.config/herdr-app/mods/jesomi-tree
   herdr-app check ~/.config/herdr-app/mods/jesomi-statusbar
   herdr-app check ~/.config/herdr-app/mods/files-editor
   herdr-app do layout.switch '{"name":"jesomi-cozy"}'
   ```

Switch between your layouts anytime with `Cmd+Shift+L` (macOS) or `Ctrl+Shift+L`.

## Features

- **Day & Night Jesomi Illustrations:** Warm starry cushion bedroom (Dark) and sunlit pastel living room with star magic wand (Light), switchable anytime under **Settings → Look → Wallpaper**.
- **Automatic Dark / Light Themes:** Matched `jesomi-cozy-dark` and `jesomi-cozy-light` color palettes that follow your system appearance.
- **Live Opacity Controls (`Settings → Look`):**
  - **Terminal opacity** (`65%` / `78%` / `87%` / `95%` / `100%`) synced with translucent `jesomi-pane` headers.
  - **Panel opacity** (`55%` / `75%` / `88%` / `Solid`) for the sidebar and right `Files`/`Changes` panel — one setting for both appearances.
- **Jesomi Buddy Companion (`mods/jesomi-buddy`):** Reacts live to `agents()` status (`working` stroll, `done` waving, `blocked` confused `?`, `idle` cozy nap—click to focus the agent or pet Jesomi; hover edit icon, right-click, or use `Rename Jesomi companion` in the palette to rename your companion).
- **Pill Tabs & Clean Panes (`mods/jesomi-tabs`, `mods/jesomi-pane`):** Floating rounded pill tabs, `Files` / `Changes` / `Commands` toolbar pills, and rounded git branch badges.
- **Bottom Status Bar (`mods/jesomi-statusbar`):** A `30px` bar under the terminal sheet with the active space/tab on the left and the live local clock (date + `HH:MM:SS`) on the right; its translucency follows **Panel opacity**.

> **Light mode tip:** While terminal and UI colors switch automatically with your OS appearance, the wallpaper image is chosen via layout options. In Light mode, open **Settings → Look** and set **Wallpaper** to **Day** (panel opacity `55%/75%/88%` tint in both appearances; **Solid** uses fully opaque theme colors).

## Companion Mods

This layout ships completely self-contained using Herdr's built-in `sheet-side` and `changes` panels plus the bundled `files-editor` Files panel (editable text previews, image preview, Save button / ⌘S, and right-click actions: open in the default app or Finder, copy path/contents, new file or folder, rename, duplicate, move to Trash). If you also use [herdr-macmon](https://github.com/JeongSoonMin/herdr-macmon) or [herdr-llmon](https://github.com/JeongSoonMin/herdr-llmon), you can add their blocks to `sidebar-lists` in your local copy.

## License

Licensed under the [MIT License](LICENSE).
