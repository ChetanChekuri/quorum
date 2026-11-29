---
title: Settings and key reference
summary: Every Setting and what it changes, and every key on the board.
section: play
order: 11
aliases: settings, keys, keyboard, shortcuts, hotkeys, key reference, command palette, commands, reduce motion, mute, pause on focus loss, agent access, import save
gdd: /design/15-ui-ux
---

Press `Esc` with nothing open to get the Menu, then choose **Settings**. On the title screen, **Settings** is in the taskbar. Settings comes in five sections: **Sound**, **Play**, **Display**, **Privacy**, and **Save**. The panel lays all five out at once; the title screen shows one section at a time, and `←` and `→` step between them. Each change applies at once.

![The Settings panel](/play/settings.png)

## Settings

| Setting                               | Effect                                                                                                                                                   |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Volume**                            | Sets the level of the effect mix. On the title screen, `←` and `→` set it.                                                                               |
| **Music**                             | Sets the level of the board's music, which plays the running system: each busy Link is a voice, and the harmony follows Apdex. At 0 the board is silent. |
| **Mute sound** (`M`)                  | Turns all sound off. The slider rests until you turn sound back on.                                                                                      |
| **Easy mode**                         | Adds Pause and the speed control, and reveals **Pause on SEV1 and SEV2**.                                                                                |
| **Pause on SEV1 and SEV2**            | Pauses the clock when a severe incident starts. Off by default.                                                                                          |
| **Pause when the window loses focus** | Pauses when you switch tabs or windows. On by default.                                                                                                   |
| **Reduce motion**                     | Cuts animation. When off, the game follows your system setting.                                                                                          |
| **Text at 150%**                      | Makes interface text larger. Cards on the board scale with zoom instead.                                                                                 |
| **Dark mode**                         | Uses the dark interface.                                                                                                                                 |
| **Language**                          | Picks the interface language.                                                                                                                            |
| **Agent access**                      | Lets a local agent read the game through the relay. It can only read. Off by default.                                                                    |
| **Share anonymous usage data**        | Sends anonymous usage data. Off stops capture. On by default.                                                                                            |
| **Privacy policy**                    | Opens the policy in a new page.                                                                                                                          |
| **Copy save as text**                 | Copies this Company as text that starts with `QSV1:`.                                                                                                    |
| **Download save file**                | Saves this Company as a file named after it, such as `quorum-acme-cloud.txt`.                                                                            |
| **Import a save file**                | Loads a Company from a save file.                                                                                                                        |
| **Paste a save**                      | Asks you to paste that `QSV1:` text and loads it.                                                                                                        |
| **Copy state as JSON**                | Copies the whole game state, for bug reports.                                                                                                            |

Settings belong to the browser, not to a Company. Read [Move a Company to another browser](/guides/move-a-company) before you use **Import a save file**, and the [privacy page](/about/privacy) for what the usage data holds.

The Menu also holds **Resume**, **Commands**, **Settings**, **Room**, **Exit company** when you can exit, and **Title screen**. **Resume** and `Esc` return to the board. Read [Play in a Room](/play/rooms) before you take a Company online.

**Commands** is the palette over the board. Press `Cmd+K` on macOS or `Ctrl+K` elsewhere to open it, type to filter, and press `Enter` to run the highlighted row. It lists every action with the key that runs it: parts to place, Node changes, Research, panels, the board view, the selection, the regions, and Settings. It holds the clock while it is open, and `Esc` closes it.

## Keys

Keys work when you are on the board and not typing in a field. They do not work while you hold `Alt`. `Esc` closes the top layer one at a time rather than closing everything, so a second press with nothing open brings up the Menu.

![The speed buttons in the toolbar](/play/speed-controls.png)

### Panels

| Key                | Action                                                   |
| ------------------ | -------------------------------------------------------- |
| `R`                | Research, once it shows                                  |
| `T`                | Team, once it shows                                      |
| `D`                | Dashboard, after `metrics`                               |
| `P`                | Playbooks, after your first Exit                         |
| `I`                | Inbox                                                    |
| `$`                | The cloud bill: Burn, Revenue, margin. It has no button. |
| `H` or `?`         | How to play                                              |
| `Esc`              | Close the top layer; with nothing open, open the Menu    |
| `Cmd+K` / `Ctrl+K` | Commands: every action, grouped by area                  |

### Clock and view

| Key            | Action                                   |
| -------------- | ---------------------------------------- |
| `Space`        | Pause or resume                          |
| `S`            | Next speed: 0.5×, 1×, 3×, 10×, then back |
| `Z`            | Undo                                     |
| `Shift+Z`, `Y` | Redo                                     |
| `Shift+T`      | Tidy by role                             |
| `Shift+F`      | Fit the board                            |
| `F`            | Fullscreen                               |
| `M`            | Mute                                     |
| `C`            | Collect the Payments drawer              |

### Build

| Key                   | Action                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `1` to `7`            | Open that build group: Edge, Compute, Data, Messaging, Platform, Observability, Managed. Only groups you can use count, in the order shown. |
| `1` to `9` in a group | Pick that part from the open list                                                                                                           |
| `Enter`               | With a part in hand, place it in the next free spot                                                                                         |
| `Esc`                 | Drop the part                                                                                                                               |

### Select and move

| Key                        | Action                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------ |
| Arrow keys                 | Select the nearest Node in that direction                                            |
| `Enter`                    | Open the selected Node's Inspector                                                   |
| `L`                        | Start a Link from the selected Node                                                  |
| `L` or `Enter` on a target | Finish the Link. `Esc` cancels.                                                      |
| `U`                        | Buy the next size for the selected Node                                              |
| `Shift+Arrows`             | Nudge the selection                                                                  |
| `Ctrl/Cmd+A`               | Select all                                                                           |
| `Ctrl/Cmd+C`, `X`, `V`     | Copy, cut, paste                                                                     |
| `Ctrl/Cmd+D`               | Duplicate                                                                            |
| `Delete`, `Backspace`      | Sell the selection, or cut the selected Link. Sell asks first, and `Enter` confirms. |

Arrow keys and `Enter` work only when the board has focus, not while a panel does.
