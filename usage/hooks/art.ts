// Everything the band draws with: the Calm Utility palette for each canvas, the
// price table, the formatters, and the SVG drawings (chip, robot, cache card).
// Pure: nothing here touches the engine.

import { ADVANCE, INTER_400, INTER_500, INTER_600 } from './font'
import type { Tone, Ttl } from '../types'

export type Mode = 'warm' | 'cold'
export type Kind = 'wide' | 'stacked' | 'tight'

// ---------- Palette ----------
// From the Scandinavian / Calm Utility design system. Light sits on Linen with
// Deep Nordic Slate ink; dark sits on Dark Slate Charcoal with Linen ink. The
// three accents are the system's sage, seaglass teal and ochre, deepened on
// light and lifted on dark so text in them clears 4.5:1 on its canvas.
export type Palette = {
  tone: Tone
  /** The band's canvas. */
  bg: string
  /** Primary text and filled dots. */
  ink: string
  /** Labels, captions, reset times. */
  muted: string
  /** Empty dots and tracks: ink blended into the canvas. */
  empty: string
  /** Text on a filled accent chip. */
  onAccent: string
  /** Warm cache: live, positive. */
  sage: string
  /** Cold cache: informational. */
  teal: string
  /** LOW: the one warning. */
  amber: string
  /** Alpha of ink for zone fills on the card. */
  zoneAlpha: number
}

export const mix = (a: string, b: string, t: number): string =>
  '#' +
  [1, 3, 5]
    .map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0'))
    .join('')

const LIGHT_BG = '#eae4d4' // backgrounds-linen
const LIGHT_INK = '#2a304a' // typography-deep
const DARK_BG = '#181c28' // backgrounds-charcoal
const DARK_INK = '#eae4d4' // linen as ink

export const PALETTE: Record<Tone, Palette> = {
  light: {
    tone: 'light',
    bg: LIGHT_BG,
    ink: LIGHT_INK,
    muted: '#555d6c', // typography-ash, one step deeper: #606878 is 4.4:1 on Linen
    empty: mix(LIGHT_INK, LIGHT_BG, 0.72),
    onAccent: LIGHT_BG,
    sage: '#4a6a3c',
    teal: '#22697c',
    amber: '#94540f',
    zoneAlpha: 0.05,
  },
  dark: {
    tone: 'dark',
    bg: DARK_BG,
    ink: DARK_INK,
    muted: '#959cab',
    empty: mix(DARK_INK, DARK_BG, 0.72),
    onAccent: DARK_BG,
    sage: '#93b283',
    teal: '#6cbccf',
    amber: '#e3a35e',
    zoneAlpha: 0.055,
  },
}

/** The person's theme setting to a canvas: anything that is not a light theme draws dark. */
export const toneOf = (theme: unknown): Tone => (typeof theme === 'string' && theme.startsWith('light') ? 'light' : 'dark')

export const hueOf = (p: Palette, mode: Mode): string => (mode === 'warm' ? p.sage : p.teal)
export const WORD: Record<Mode, string> = { warm: 'WARM', cold: 'COLD' }

// ---------- The cache clock ----------
/** How long the prompt cache lives after a request: 5 minutes, or an hour where the engine asks for it. */
export const TTL_MS: Record<Ttl, number> = { '5m': 5 * 60_000, '1h': 60 * 60_000 }

// ---------- Prices ----------
// Estimates, not your bill: list prices in $ per million tokens, input and cache
// read, from platform.claude.com/docs/en/about-claude/pricing (December 2026).
// A cache write costs 1.25x input for 5 minutes and 2x for an hour. `over` holds
// the rates of a prompt longer than `at` tokens. Edit this table when prices
// change; a version that isn't in it gets no price rather than a wrong one.
type Rate = { input: number; read: number }
export type Model = Rate & { id: string; family: string; name: string; over?: Rate & { at: number } }

const FAMILIES: Record<string, string> = { fable: 'Fable', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' }
const row = (id: string, input: number, read: number, over?: Model['over']): Model => {
  const family = id.split('-')[0] ?? id
  return { id, family, name: FAMILIES[family] ?? family, input, read, ...(over ? { over } : {}) }
}

/** Newest first within a family: the first row of each is the one the card compares with. */
export const MODELS: Model[] = [
  row('fable-5-2', 8, 0.2),
  row('fable-5-1', 10, 0.25),
  row('fable-5', 10, 1),
  row('opus-5-6', 4, 0.2),
  row('opus-5-5', 4, 0.2),
  row('opus-5', 5, 0.5),
  row('opus-4-8', 5, 0.5),
  row('opus-4-7', 5, 0.5),
  row('opus-4-6', 5, 0.5),
  row('opus-4-5', 5, 0.5),
  row('sonnet-5-6', 2, 0.1),
  row('sonnet-5-5', 2, 0.1),
  row('sonnet-5', 2, 0.2),
  row('sonnet-4-6', 3, 0.3),
  row('sonnet-4-5', 3, 0.3),
  row('haiku-5-5', 0.1, 0.01, { at: 100_000, input: 0.5, read: 0.05 }),
  row('haiku-4-5', 1, 0.1),
]

/** A model id's family and version, as MODELS spells it: `claude-opus-5-6[1m]` is `opus-5-6`; null for any other id. */
export const versionOf = (model: string | null | undefined): string | null => {
  const m = /(fable|opus|sonnet|haiku)-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?/.exec((model ?? '').toLowerCase())
  return m ? [m[1], m[2], m[3]].filter(Boolean).join('-') : null
}

export const modelOf = (version: string | null): Model | undefined => MODELS.find(m => m.id === version)
const rateOf = (m: Model, prompt: number): Rate => (m.over && prompt > m.over.at ? m.over : m)

/** What writing `tokens` to the cache costs, in a prompt of `prompt` tokens. */
export const writeCost = (m: Model, tokens: number, ttl: Ttl, prompt = tokens): number =>
  (tokens / 1e6) * rateOf(m, prompt).input * (ttl === '1h' ? 2 : 1.25)
export const readCost = (m: Model, tokens: number): number => (tokens / 1e6) * rateOf(m, tokens).read

/** Loading the context for the next message: a read on the model whose cache is live, a full write on any other. */
export const costOf = (m: Model, v: CacheView): number =>
  v.live && m.id === v.heldBy ? readCost(m, v.tokens) : writeCost(m, v.rewrite, v.ttl)

/** The four models the card compares: this session's version, the one holding the cache, else the family's newest. */
export const columnsOf = (v: CacheView): Model[] =>
  Object.keys(FAMILIES).flatMap(f => {
    const all = MODELS.filter(m => m.family === f)
    return all.find(m => m.id === v.mine) ?? all.find(m => m.id === v.heldBy) ?? all[0] ?? []
  })

export const usd = (n: number): string => '$' + n.toFixed(2)
/** An estimated price: marked as one, and never a bare zero. */
export const est = (n: number): string => (n > 0 && n < 0.005 ? '<$0.01' : `~${n >= 10 ? '$' + Math.round(n) : usd(n)}`)
/** Where the context bar turns ochre, as a percent of the window. */
export const CTX_AT = 80
/** Where the last turn's cache hit rate stops reading as healthy, as a percent. */
export const HIT_OK = 80
/** The share of a turn's input the cache served, 0 to 1; null when it had no input. */
export const hitOf = (read: number, write: number, input: number): number | null => {
  const all = read + write + input
  return all > 0 ? read / all : null
}
export const tok = (n: number): string => (n >= 1e6 ? `${Number((n / 1e6).toFixed(1))}M` : `${Math.round(n / 1000)}k`)

/** A span the way the band writes it: 18m, 2h 5m, 3d 9h. */
export const fmtSpan = (ms: number): string => {
  const mins = Math.max(0, Math.floor(ms / 60000))
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ${mins % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

/** What every drawing of the cache reads. */
export type CacheView = {
  /** Warm when the next message reads the cache, cold when it re-writes it. */
  mode: Mode
  /** Whether the cache is still there; cold and live means the session moved to another model. */
  live: boolean
  /** How long since the last request, written out: 3d 9h, 18m. */
  idle: string
  /** How long the cache lives after a request. */
  ttl: Ttl
  /** Milliseconds until the cache expires; 0 once it has. */
  leftMs: number
  /** The same in whole minutes, rounded up. */
  leftMin: number
  /** Why the next message re-writes the context; empty while warm. */
  why: string
  /** Context the next request re-sends. */
  tokens: number
  /** The part of it a cold cache has to write again. */
  rewrite: number
  /** The model's context window; 0 when unknown. */
  window: number
  /** The version this session's next message runs on, or null when it isn't one the band knows. */
  mine: string | null
  /** The version whose cache it is. */
  heldBy: string | null
  /** Share of the last turn's input the cache served, 0 to 1; null before a turn. */
  hit: number | null
  /** Why the last turn missed the cache; null when it didn't. */
  miss: string | null
  /** What the session has cost, in dollars; null when the host keeps no ledger. */
  spend: number | null
  /** Of that, the estimated cost of writing again what the cache had held. */
  rewrites: number
}

export const mineModel = (v: CacheView): Model | undefined => modelOf(v.mine)

// ---------- SVG helpers ----------
const FACES: Record<400 | 500 | 600, string> = { 400: INTER_400, 500: INTER_500, 600: INTER_600 }

export const svgDoc = (w: number, h: number, body: string, weights: readonly (400 | 500 | 600)[]): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
  (weights.length
    ? '<style>' +
      weights.map(wt => `@font-face{font-family:CU;font-weight:${wt};src:url(data:font/woff;base64,${FACES[wt]}) format('woff')}`).join('') +
      "text{font-family:CU,Inter,system-ui,'Segoe UI',sans-serif;font-variant-numeric:tabular-nums}</style>"
    : '') +
  body +
  '</svg>'

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A word's width in px at a size, weight and tracking (em), measured from Inter's advances. */
export const measure = (word: string, size: number, weight: 400 | 500 | 600, tracking = 0): number => {
  const adv = ADVANCE[weight]
  let em = 0
  for (const ch of word) em += adv[ch] ?? 0.6
  return em * size + Math.max(0, [...word].length - 1) * tracking * size
}

type TextOpts = { size?: number; weight?: 400 | 500 | 600; fill: string; tracking?: number; anchor?: 'start' | 'middle' | 'end' }
const text = (x: number, y: number, s: string, o: TextOpts): string =>
  `<text x="${r1(x)}" y="${r1(y)}" font-size="${o.size ?? 12}" font-weight="${o.weight ?? 400}" fill="${o.fill}"` +
  (o.tracking ? ` letter-spacing="${o.tracking}em"` : '') +
  (o.anchor && o.anchor !== 'start' ? ` text-anchor="${o.anchor}"` : '') +
  `>${esc(s)}</text>`

const r1 = (n: number): number => Math.round(n * 10) / 10

/** An overline: tiny, semibold, uppercase, tracked. The one place the band uses capitals for words. */
const overline = (x: number, y: number, s: string, p: Palette, size = 12): string => text(x, y, s, { size, weight: 600, fill: p.muted, tracking: 0.08 })

/** A slim rounded track with a filled share, the card's one kind of meter. */
const track = (x: number, y: number, w: number, share: number, fill: string, p: Palette, h = 4): string => {
  const f = Math.max(0, Math.min(1, share)) * w
  return (
    `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${h}" rx="${h / 2}" fill="${p.empty}"/>` +
    (f > 0 ? `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(Math.max(h, f))}" height="${h}" rx="${h / 2}" fill="${fill}"/>` : '')
  )
}

// ---------- Chips (WARM, COLD, YOU) ----------
// A text background can't be rounded, so a chip is a small drawing, sized from
// the font's own advances: the word plus 7 px each side.
export const chipShapes = (x: number, y: number, word: string, fill: string, ink: string, size: number): { w: number; h: number; svg: string } => {
  const tracking = 0.06
  const pad = Math.round(size * 0.65)
  const w = Math.ceil(measure(word, size, 600, tracking) + pad * 2)
  const h = Math.round(size * 1.7)
  return {
    w,
    h,
    svg:
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.round(h * 0.28)}" fill="${fill}"/>` +
      text(x + w / 2 + (tracking * size) / 2, y + h / 2 + size * 0.36, word, { size, weight: 600, fill: ink, tracking, anchor: 'middle' }),
  }
}

/** The WARM or COLD chip beside the robot in the band's row. */
export const chipSvg = (mode: Mode, p: Palette): { source: string; w: number; h: number } => {
  const c = chipShapes(0, 0, WORD[mode], hueOf(p, mode), p.onAccent, 11)
  return { source: svgDoc(c.w, c.h, c.svg, [600]), w: c.w, h: c.h }
}

// ---------- The robot: a slow, small bob when warm; still and pale when cold ----------
const ROBO_PIX = ['..X..X..', 'XXXXXXXX', 'XXXXXXXX', 'X.XXXX.X', 'XXXXXXXX', 'XXXXXXXX', 'X..XX..X']

// One path, not a rect per pixel: separate rects at fractional sizes leave seams.
const pixels = (u: number, fill: string): string => {
  let d = ''
  ROBO_PIX.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === 'X') d += `M${r1(x * u)} ${r1(y * u)}h${r1(u)}v${r1(u)}h${r1(-u)}z`
    }),
  )
  return `<path d="${d}" fill="${fill}"/>`
}

/** The robot in a box `size` px square at x, y. Warm uses SMIL, so its Svg needs isInteractive. */
export const roboShapes = (x: number, y: number, size: number, mode: Mode, p: Palette): string => {
  const u = size / 9
  const ox = x + (size - 8 * u) / 2
  const oy = y + (size - 7 * u) / 2
  if (mode === 'warm') {
    const ease = 'calcMode="spline" keyTimes="0;0.5;1" keySplines=".45 0 .55 1;.45 0 .55 1"'
    return (
      `<g transform="translate(${r1(ox)} ${r1(oy)})"><g>` +
      `<animateTransform attributeName="transform" type="translate" values="0 0.4;0 ${r1(-0.6 * u)};0 0.4" dur="3.2s" repeatCount="indefinite" ${ease}/>` +
      pixels(u, p.sage) +
      `</g></g>`
    )
  }
  return `<g transform="translate(${r1(ox)} ${r1(oy)})">${pixels(u, mix(p.teal, p.bg, 0.35))}</g>`
}

/** The robot beside the chip in the band's row. */
export const ROBO_SIZE = 20
export const roboSvg = (mode: Mode, p: Palette): string => svgDoc(ROBO_SIZE, ROBO_SIZE, roboShapes(0, 0, ROBO_SIZE, mode, p), [])

// ---------- The cache card ----------
/** How much the card's type and meters are scaled: bigger when the band is wide enough to spare it. */
export const cardScale = (W: number): number => (W >= 900 ? 1.45 : W >= 640 ? 1.2 : 1)

/**
 * The band's width in CSS pixels for a column count: a column counted
 * as 16 px, plus the five cells the engine keeps for its [-]. The card is drawn at this
 * width and the app scales it to the slot, keeping its proportions.
 */
export const bandPx = (columns: number): number => (columns + 5) * 16

const PAD = 12 // outer margin and the gap between zones

export const cardSvg = (v: CacheView, W: number, p: Palette): { source: string; w: number; h: number; alt: string } => {
  const cold = v.mode === 'cold'
  const hue = hueOf(p, v.mode)
  const k = cardScale(W)
  const n = (px: number): number => Math.round(px * k)
  const IN = n(16)
  const zone = (x: number, y: number, w: number, h: number) =>
    `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${h}" rx="8" fill="${p.ink}" fill-opacity="${p.zoneAlpha}"/>`
  const OV = n(12)
  const BIG = n(30)
  const BODY = n(14)
  const BAR = Math.max(4, n(5))
  // Every card is the same height.
  const CARD_H = n(96)

  // A zone's headline figure and its small unit, top right, each placed from the font's own advances.
  const headline = (x: number, y: number, w: number, big: string, unit: string): string => {
    const uw = unit ? measure(unit, n(15), 400) + n(8) : 0
    const right = x + w - IN
    return (
      text(right - uw, y + n(37), big, { size: BIG, weight: 500, fill: p.ink, tracking: -0.02, anchor: 'end' }) +
      (unit ? text(right, y + n(37), unit, { size: n(15), fill: p.muted, anchor: 'end' }) : '')
    )
  }

  // How long since the last request, and how much of the cache's life is left.
  const zoneIdle = (x: number, y: number, w: number, h: number) => {
    const cx = x + IN
    const cw = w - IN * 2
    let g = zone(x, y, w, h)
    g += roboShapes(cx - 2, y + n(12), n(18), v.mode, p)
    const chip = chipShapes(cx + n(20), y + n(12), WORD[v.mode], hue, p.onAccent, n(12))
    g += chip.svg + overline(cx + n(20) + chip.w + 8, y + n(27), 'IDLE', p, OV)
    g += headline(x, y, w, v.idle, '')
    g += track(cx, y + h - n(40), cw, cold ? 0 : v.leftMs / TTL_MS[v.ttl], hue, p, BAR)
    g += text(cx, y + h - n(14), cold ? v.why : `cold in ${v.leftMin}m`, { size: BODY, weight: 500, fill: hue })
    g += text(cx + cw, y + h - n(14), `${v.ttl} cache`, { size: BODY, fill: p.muted, anchor: 'end' })
    return g
  }

  // How much the cache holds, or has to be written again, as a share of the context window.
  const zoneSize = (x: number, y: number, w: number, h: number) => {
    const cx = x + IN
    const cw = w - IN * 2
    const size = cold ? v.rewrite : v.tokens
    const share = v.window > 0 ? Math.min(1, size / v.window) : 0
    let g = zone(x, y, w, h)
    g += overline(cx, y + n(27), cold ? 'TO RE-WRITE' : 'IN CACHE', p, OV)
    g += headline(x, y, w, tok(size), 'tokens')
    g += track(cx, y + h - n(40), cw, share, share * 100 >= CTX_AT ? p.amber : p.ink, p, BAR)
    g += text(cx, y + h - n(14), v.window > 0 ? `${Math.round(share * 100)}% of the ${tok(v.window)} context` : 'context window unknown', { size: BODY, fill: p.muted })
    return g
  }

  // How well the last turn used the cache, and what the session has cost.
  const zoneTurn = (x: number, y: number, w: number, h: number) => {
    const cx = x + IN
    const cw = w - IN * 2
    const hit = v.hit
    const ok = hit !== null && hit * 100 >= HIT_OK
    let g = zone(x, y, w, h)
    g += overline(cx, y + n(27), 'LAST TURN', p, OV)
    const big = hit === null ? '–' : `${Math.round(hit * 100)}%`
    g += headline(x, y, w, big, 'from cache')
    // Why it missed goes under the title; where the card is too narrow for that, in place of the session's cost, which the row shows too.
    const missed = v.miss ? { words: `missed: ${v.miss}`, style: { size: BODY, weight: 500 as const, fill: p.amber } } : null
    const fits = missed && measure(missed.words, BODY, 500) + measure(big, BIG, 500) + measure('from cache', n(15), 400) + n(20) <= cw
    if (missed && fits) g += text(cx, y + n(46), missed.words, missed.style)
    g += track(cx, y + h - n(40), cw, hit ?? 0, ok ? p.sage : p.amber, p, BAR)
    const spent = v.spend === null ? 'session cost unknown' : `session ~${usd(v.spend)}${v.rewrites > 0 ? ` · ${est(v.rewrites)} re-writes` : ''}`
    g += missed && !fits ? text(cx, y + h - n(14), missed.words, missed.style) : text(cx, y + h - n(14), spent, { size: BODY, fill: p.muted })
    return g
  }

  // What loading the context for the next message costs on each model: per model, the
  // cost over the name, then a column that runs the chart's full height. A switch
  // re-writes the whole context, so while warm only this session's model is cheap.
  const zoneCost = (x: number, y: number, w: number, h: number) => {
    const cx = x + IN
    const cw = w - IN * 2
    const models = columnsOf(v)
    let g = zone(x, y, w, h)
    const title = 'NEXT, CONTEXT ONLY'
    g += overline(cx, y + n(27), title, p, OV)
    const note = 'switch = re-write'
    if (!cold && measure(title, OV, 600, 0.08) + measure(note, OV, 400) + n(12) <= cw) {
      g += text(cx + cw, y + n(27), note, { size: OV, fill: p.muted, anchor: 'end' })
    }
    const top = Math.max(...models.map(m => writeCost(m, v.rewrite, v.ttl)))
    const pw = cw / models.length
    const widest = Math.max(...models.flatMap(m => [est(costOf(m, v)), m.name].map(s => measure(s, BODY, 600))))
    // The columns slim down before they touch the words.
    const colW = Math.max(4, Math.min(n(14), Math.floor(pw - widest - n(10))))
    const chartTop = y + n(40)
    const chartBottom = y + h - n(14)
    const chartH = chartBottom - chartTop
    models.forEach((m, i) => {
      const mine = m.id === v.mine
      const x0 = cx + i * pw
      const cost = costOf(m, v)
      const tw = Math.max(measure(est(cost), BODY, mine ? 600 : 400), measure(m.name, BODY, mine ? 600 : 400))
      const bx = Math.min(x0 + tw + n(10), x0 + pw - colW - n(4))
      const bh = top > 0 ? Math.max(3, Math.round((cost / top) * chartH)) : 3
      g += text(x0, chartTop + BODY, est(cost), { size: BODY, weight: mine ? 600 : 400, fill: mine ? p.ink : p.muted })
      g += text(x0, chartBottom, m.name, { size: BODY, weight: mine ? 600 : 400, fill: mine ? p.ink : p.muted })
      g += `<rect x="${r1(bx)}" y="${r1(chartTop)}" width="${colW}" height="${r1(chartH)}" rx="3" fill="${p.empty}"/>`
      g += `<rect x="${r1(bx)}" y="${r1(chartBottom - bh)}" width="${colW}" height="${bh}" rx="3" fill="${mine ? hue : mix(p.muted, p.bg, 0.3)}"/>`
    })
    return g
  }

  // Always a 2 x 2 grid: idle and cache on top, last turn and cost beneath.
  const inner = W - PAD * 2
  const half = (inner - PAD) / 2
  const H = CARD_H * 2 + PAD
  const g =
    zoneIdle(PAD, 0, half, CARD_H) +
    zoneSize(PAD + half + PAD, 0, half, CARD_H) +
    zoneTurn(PAD, CARD_H + PAD, half, CARD_H) +
    zoneCost(PAD + half + PAD, CARD_H + PAD, half, CARD_H)
  const top = 0
  const h = top + H + PAD
  const body = `<rect width="${W}" height="${h}" fill="${p.bg}"/><g transform="translate(0 ${top})">${g}</g>`
  const mine = mineModel(v)
  const price = mine ? ` Loading the context for the next message on ${mine.name}: ${est(costOf(mine, v))}.` : ''
  const turn = v.hit === null ? '' : ` Last turn ${Math.round(v.hit * 100)}% read from cache${v.miss ? `, missed: ${v.miss}` : ''}.`
  const spent = v.spend === null ? '' : ` Session ~${usd(v.spend)}.`
  const alt = cold
    ? `Cache cold: ${v.why}. Idle ${v.idle}. Next message re-writes ${tok(v.rewrite)} tokens.${turn}${spent}${price}`
    : `Cache warm. Goes cold in ${v.leftMin} minutes. ${tok(v.tokens)} tokens cached.${turn}${spent}${price}`
  return { source: svgDoc(W, h, body, [400, 500, 600]), w: W, h, alt }
}
