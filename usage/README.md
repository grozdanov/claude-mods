# Usage

A calm band above the prompt, drawn in the Scandinavian / Calm Utility style. It shows how much of your 7-day (7D) and 5-hour (5H) usage windows is **left**, as an ink dot bar with the reset time. A window under 15% gets an ochre **LOW**.

When you're on pace to use up a window before it resets, the band says so in ochre, such as **out in ~1h 20m**. The forecast assumes you keep using it at your average pace since the window began, so a burst or a break shifts it. Where the row is short of space, the forecast takes the place of LOW and the reset time. It stays quiet until a tenth of the window has passed and a tenth is used, and when you'd only just run out before the reset.

After your first reply it also tracks the prompt cache, which keeps your chat cheap to continue. It lasts an hour after your last message on a Claude subscription, and 5 minutes on an API key or once a subscription draws on usage credits. Claude Code reports which one applies and when it expires, and the band follows that:

- **WARM** (sage, the robot bobs slowly): the cache is live. The band shows the minutes left and what loading the chat for your next message costs at the cache-read rate.
- **COLD** (teal, the robot is still): the cache has expired, or you switched to a model that doesn't have it, so your next message writes the whole chat again. The band shows the price first.

Next to the windows, the band shows two more figures once there is a reply:

- **CTX** is how full the context window is, as a dot bar. It turns ochre from 80%, when compaction is near.
- **SESSION** is what the session has cost so far, as the app estimates it. Usage within a subscription plan isn't billed in dollars.

The chevron at the top right folds the cache card: **∧** opens it and **∨** folds it away. Warm starts folded and cold starts open, so you see the price before you send. The card shows:

- **Idle:** how long since your last message, how long the cache lasts, and when it expires or expired.
- **In cache / To re-write:** how many tokens the next message reads from the cache, or has to write again.
- **Last turn:** how much of its input the cache served (sage from 80%, ochre below). If it missed the cache, the card says why, such as `missed: tools changed`. Below that is the session spend, with the part that went on writing again what the cache had held.
- **Next, context only:** what loading the chat for the next message costs on each model. It leaves out the reply and any tool calls after it. A cache belongs to one model, so switching means paying for a full re-write.

The card is a 2 × 2 grid, and its type grows with the width of the band. In the terminal the card is plain text.

## Install

At the prompt of a Claude Code terminal session:

```bash
/plugin install usage --marketplace grozdanov/claude-mods
```

From a shell:

```bash
claude plugin install usage --marketplace grozdanov/claude-mods
```

Answer `y` to add the marketplace, then pick a scope (user is first). The band shows above the prompt from then on.

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `grozdanov/claude-mods`, then Add plugin.

The band draws in the terminal, the desktop app and the VS Code extension.

## Fits any width

- **Wide:** the windows, CTX, SESSION and the cache state sit on one row.
- **Half width:** each window stacks into a small block.
- **Narrow:** the windows, CTX, SESSION and the cache state stay on one line, as small blocks.
- **Terminal:** the same facts as plain text.

## Theme

The band follows your Claude theme setting. A light theme draws on Linen (#EAE4D4) with Deep Nordic Slate ink. Any other theme draws on Dark Slate Charcoal (#181C28) with Linen ink.

## Cost

Running the band costs nothing. It reads the app's own figures and never calls a model. Dollar figures marked `~` are estimates, not your bill. Session spend is the app's own estimate. The next-message and re-write prices come from the `MODELS` table in `hooks/art.ts`, which holds list prices by model version, so edit that table when prices change. A version that isn't in it gets no price. Fast mode and regional rates aren't included.

Subagents don't count: only your main chat moves the cache clock. In an older Claude Code that doesn't report its cache, the band counts from your last message instead.

## Files

- `hooks/register.tsx` holds the hooks and the band's layout.
- `hooks/art.ts` holds the palette, the prices and the SVG drawings (chip, robot, card).
- `hooks/font.ts` holds Inter 4.0 (SIL OFL 1.1), subset and embedded, because an SVG can't reach the app's fonts.
- `hooks/usage.test.tsx` holds the tests, which run with `claude plugin test <folder>`.
- [`docs/architecture.md`](docs/architecture.md) explains how the mod works inside, and `docs/index.html` shows it in pictures: open it in a browser, or host the `docs` folder on any static server. After changing `art.ts` or `font.ts`, run `node docs/build.mjs` to refresh its copy of the drawings.

## License

MIT (see `../LICENSE`). The embedded Inter font is under the SIL Open Font License 1.1 (see `../LICENSE-Inter.txt`).
