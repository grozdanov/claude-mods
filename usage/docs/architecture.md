# Usage mod architecture

How the `usage` mod works inside. For what the band shows and how to install it, see the [README](../README.md).

## Overview

The mod is a Claude Code plugin with one hooks module. It listens to engine events, keeps a few facts in session state, and draws the band above the prompt from them. It never calls a model, so it uses no tokens.

```mermaid
flowchart LR
  E[Claude Code engine] -->|events and usage figures| H[Event hooks]
  H -->|update| S[(Session state)]
  S -->|read| R[Render hook]
  T[30s timer and cache expiry] -->|redraw| R
  R --> B[Band and card]
  B -->|chevron press| S
```

## Files

| File | Role |
| --- | --- |
| `.claude-plugin/plugin.json` | Manifest: name, version, and where the state types are |
| `hooks/hooks.json` | Points the engine at `register.tsx` |
| `hooks/register.tsx` | Event hooks, state updates, the forecast, and the band's layout |
| `hooks/art.ts` | Pure functions and data: palette, prices, formatters, SVG drawings. Never touches the engine |
| `hooks/font.ts` | Embedded Inter subset and its letter widths, used to measure text in the SVGs |
| `types/index.d.ts` | The types of everything kept in state |
| `hooks/usage.test.tsx` | Tests |

## State

The state lives in the engine under the `usage` plugin name. Changing a value redraws the band.

| Key | Holds |
| --- | --- |
| `windows` | The 7D and 5H windows: percent used and reset time |
| `cache` | Last request time, context size, model, cache lifetime and expiry, latest miss |
| `last` | The last turn's input tokens: read from cache, written to it, uncached |
| `spend` | Session cost, and the estimated part spent on re-writes |
| `fold` | Whether the card is open, and the cache state that choice was made in |
| `tone` | Light or dark, from the theme setting |

## Events

| Event | What the mod does |
| --- | --- |
| `session.start` | Loads the windows, spend and theme, and starts the 30-second redraw |
| `classic.SessionStart` | Resume or fork: estimates the cache state from the time away. Clear or compact: resets the cache facts |
| `session.measure` | Copies new usage, cost, context and cache figures into state |
| `turn.step` | Stamps each main-thread request, then checks its response for a cache miss |
| `turn.complete` | Refreshes the cache and spend figures, and records the last turn |
| `classic.PostModelSwitch` | Records the new model, so the next message is priced as a re-write |
| `config.set` (theme) | Switches between the light and dark palettes |
| `ui.render` (`AbovePrompt`) | Draws the band |

Subagent requests and turns are ignored, so only the main chat moves the cache clock.

## How the figures are worked out

**Warm or cold.** The engine reports when the cache expires. Until it does, the mod uses the last request time plus the cache lifetime (5 minutes or 1 hour, assuming 1 hour if unknown). The band is WARM while the cache is live and belongs to the current model, otherwise COLD. A timer redraws the band when the cache expires.

**Next-message price.** This covers loading the context only. The model that holds a live cache pays the cache-read rate. Any other case pays the write rate: 1.25× the input price for a 5-minute cache, 2× for an hour. Prices come from the `MODELS` table in `art.ts`, and an unknown model version gets no price.

**Cache misses.** After each response, the mod compares the tokens read from the cache with what the previous request left there. If at least 5% of those had to be written again, it counts as a miss. Only the tokens written again go into the re-write total, not new conversation.

**Forecast.** The mod takes the average pace since the window began and works out when it would hit 100%. It warns only when at least 10% of the time has passed, at least 10% is used, and running out would come at least 5% of the window before the reset.

## Drawing

1. `viewOf` turns the state and the current time into one `CacheView`, which both the row and the card read.
2. `planOf` picks the roomiest layout that fits the width: `wide` (one row), `stacked` (small blocks) or `tight` (blocks with shorter bars). Before giving up the single row, it shortens the forecast text.
3. If the card is open, `cardSvg` draws the 2 × 2 grid as one SVG. The terminal gets the same facts as text.

The card starts folded when WARM and open when COLD. Your choice holds until the cache state flips.

## Changing the mod

- **Prices:** edit `MODELS` in `art.ts`.
- **Forecast and warning thresholds:** `PACE_*`, `LOW_AT` and `MISS_AT` in `register.tsx`, `CTX_AT` and `HIT_OK` in `art.ts`.
- **New state:** declare it in `types/index.d.ts` first.
- **Releases:** raise the version in `plugin.json`, because the updater compares it.

From the repository root, check a change with:

```bash
claude plugin test usage
```

```bash
claude plugin validate usage
```
