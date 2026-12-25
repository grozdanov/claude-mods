// The page's pictures. Art (art.js) is the mod's own drawing code; the few
// rules that live in hooks/register.tsx (warm or cold, forecast, miss) are
// restated here, each next to the name it has there.
const $ = id => document.getElementById(id)
const { est, usd, tok, fmtSpan } = Art
const MIN = 60_000, HOUR = 60 * MIN
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const radio = name => document.querySelector(`input[name="${name}"]:checked`).value
const FAMILIES = ['fable', 'opus', 'sonnet', 'haiku'].map(f => Art.MODELS.find(m => m.family === f))
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
/** A figure's drawing width: narrower on a phone, so its words stay readable. */
const sized = (svg, h, narrow = h) => {
  const W = svg.parentElement.clientWidth < 600 ? 440 : 1100
  svg.setAttribute('viewBox', `0 0 ${W} ${W === 440 ? narrow : h}`)
  return W
}
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size ?? 16}" class="${o.c ?? ''}" ${o.end ? 'text-anchor="end"' : o.mid ? 'text-anchor="middle"' : ''}>${esc(s)}</text>`

for (const w of [400, 500, 600]) {
  const face = new FontFace('CU', `url(data:font/woff;base64,${Art['INTER_' + w]})`, { weight: String(w) })
  document.fonts.add(face)
  face.load().then(() => w === 600 && drawAll())
}

// ---------- Theme: the mod's two palettes ----------
let P = Art.PALETTE.light
const setTheme = t => {
  P = Art.PALETTE[t]
  const root = document.documentElement
  root.dataset.theme = t
  for (const [k, v] of Object.entries({ bg: P.bg, ink: P.ink, muted: P.muted, empty: P.empty, on: P.onAccent, sage: P.sage, teal: P.teal, amber: P.amber })) root.style.setProperty('--' + k, v)
}

// ---------- The band ----------
// Inline, a drawing uses the page's fonts, so its embedded copy goes; so does its motion when asked.
const inline = svg => {
  const s = svg.replace(/<style>.*?<\/style>/s, '')
  return still ? s.replace(/<animateTransform.*?\/>/g, '') : s
}
const dots = (share, n, on = 'on') => {
  const k = Math.max(0, Math.min(n, Math.round(share * n)))
  return `<span class="dots">${Array.from({ length: n }, (_, i) => `<i class="${i < k ? on : ''}"></i>`).join('')}</span>`
}

const LENGTH = { '5H': 5 * HOUR, '7D': 7 * 24 * HOUR }
/** runsOutIn: milliseconds until the window runs out at its average pace, or null to stay quiet. */
const runsOutIn = w => {
  const L = LENGTH[w.name], elapsed = L - w.reset
  if (w.reset <= 0 || w.used < 10 || w.used >= 100 || elapsed < L * 0.1) return null
  const left = (elapsed / w.used) * (100 - w.used)
  return w.reset - left >= L * 0.05 ? left : null
}

const LAYOUTS = [
  { kind: 'wide', word: true, say: 'One row, with everything.' },
  { kind: 'wide', say: 'One row, without the word “resets”.' },
  { kind: 'wide', word: true, brief: true, say: 'One row: the forecast stands in for the reset time.' },
  { kind: 'wide', brief: true, say: 'One row: the forecast stands in for the reset time.' },
  { kind: 'stacked', word: true, say: 'Small blocks, side by side.' },
  { kind: 'tight', word: true, say: 'Small blocks with shorter bars.' },
]

const windowHtml = (w, L) => {
  const n = L.kind === 'tight' ? 6 : 10
  const left = Math.round(100 - w.used), out = runsOutIn(w)
  const brief = L.brief && out !== null
  const low = left < 15 && !brief ? '<b class="a">LOW</b>' : ''
  const pct = `<b class="${left < 15 || out !== null ? 'a' : ''}">${left}% left</b>`
  const when = out === null ? '' : `<span class="a">· ${brief ? 'out' : 'out in'} ~${fmtSpan(out)}</span>`
  const reset = brief ? '' : fmtSpan(w.reset)
  const head = `<span class="m">${w.name}</span>${dots(left / 100, n)}`
  if (L.kind === 'wide') return `<div class="part">${head}${pct}${low}${when}${reset ? `<span class="m">· ${L.word ? 'resets ' : ''}${reset}</span>` : ''}</div>`
  return `<div class="part"><div class="line">${head}</div><div class="line">${pct}${low}${when}</div><span class="m">resets ${reset}</span></div>`
}

const bandHtml = (windows, v, L, open) => {
  const wide = L.kind === 'wide', n = L.kind === 'tight' ? 6 : 10
  const ctx = Math.round((v.tokens / v.window) * 100), hot = ctx >= Art.CTX_AT
  const bar = `<span class="m">CTX</span>${dots(ctx / 100, n, hot ? 'hot' : 'on')}`
  const price = `${est(Art.costOf(Art.modelOf(v.mine), v))} next`
  const cold = v.mode === 'cold'
  const [lead, rest] = cold ? [price, v.live ? v.why : `idle ${v.idle}`] : [`${v.leftMin}m left`, price]
  const leadHtml = `<b style="color:var(--${cold ? 'ink' : 'sage'})">${lead}</b>`
  const badge = inline(Art.roboSvg(v.mode, P)) + inline(Art.chipSvg(v.mode, P).source)
  const fold = `<button class="fold" type="button" aria-expanded="${open}" aria-label="${open ? 'Fold the card' : 'Open the card'}"><svg viewBox="0 0 16 16"><path d="${open ? 'M3 6l5 5 5-5' : 'M3 10l5-5 5 5'}" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>`
  const spend = `~${usd(v.spend)}`
  const body = wide
    ? `<div class="part">${bar}<b class="${hot ? 'a' : ''}">${ctx}%</b></div><div class="part"><span class="m">SESSION</span><b>${spend}</b></div><div class="part">${badge}${leadHtml}<span class="m">· ${rest}</span></div>`
    : `<div class="part"><div class="line">${bar}</div><b class="${hot ? 'a' : ''}">${ctx}% full</b></div><div class="part"><div class="m">SESSION</div><b>${spend}</b></div><div class="part"><div class="line">${badge}</div>${leadHtml}<br><span class="m">${rest}</span></div>`
  return `<div class="row ${wide ? '' : 'blocks'}"><b>USAGE</b>${windows.map(w => windowHtml(w, L)).join('')}${body}${fold}</div>`
}

/** planOf, by measuring instead of counting columns: the first layout that fits. */
const fitBand = (box, windows, v, open) => {
  for (const L of LAYOUTS) {
    box.innerHTML = bandHtml(windows, v, L, open)
    const row = box.firstElementChild
    if (row.scrollWidth <= row.clientWidth) return L
  }
  box.firstElementChild.classList.add('wrap')
  return LAYOUTS.at(-1)
}

// ---------- The live band ----------
const session = { tokens: 245_000, held: 'opus-5-6', mine: 'opus-5-6', spend: 4.12, rewrites: 0, hit: 0.97, miss: null, fold: { mode: 'warm', open: true } }

/** viewOf: the session and the clock, as the one view every drawing reads. */
const viewOf = (s, idleMin, ttl) => {
  const idle = idleMin * MIN, life = Art.TTL_MS[ttl], leftMs = Math.max(0, life - idle)
  const live = leftMs > 0, moved = s.mine !== s.held
  return {
    mode: live && !moved ? 'warm' : 'cold', live, idle: fmtSpan(idle), ttl, leftMs, leftMin: Math.ceil(leftMs / MIN),
    why: live ? (moved ? 'model changed' : '') : `expired ${fmtSpan(idle - life)} ago`,
    tokens: s.tokens, rewrite: s.tokens, window: 1_000_000, mine: s.mine, heldBy: s.held,
    hit: s.hit, miss: s.miss, spend: s.spend, rewrites: s.rewrites,
  }
}
const liveView = () => viewOf(session, +$('idle').value, radio('ttl'))

const drawLive = () => {
  const v = liveView(), idle = +$('idle').value, cold = v.mode === 'cold'
  const open = session.fold?.mode === v.mode ? session.fold.open : cold
  const box = $('live')
  fitBand(box, [{ name: '7D', used: 29, reset: 81 * HOUR - idle * MIN }, { name: '5H', used: 42, reset: 155 * MIN - idle * MIN }], v, open)
  if (open) {
    const card = Art.cardSvg(v, Math.max(680, box.clientWidth), P)
    box.insertAdjacentHTML('beforeend', `<div class="card">${inline(card.source)}</div>`)
    const svg = box.lastElementChild.firstElementChild
    svg.setAttribute('role', 'img')
    svg.setAttribute('aria-label', card.alt)
  }
  box.querySelector('.fold').onclick = () => {
    session.fold = { mode: v.mode, open: !open }
    drawLive()
    box.querySelector('.fold').focus()
  }
  $('idle-out').textContent = fmtSpan(idle * MIN)
  // The slider's own track shows where the cache runs out.
  const end = session.mine === session.held ? (Art.TTL_MS[v.ttl] / MIN / 90) * 100 : 0
  $('idle').style.setProperty('--track', `linear-gradient(90deg,var(--sage) ${end}%,var(--teal) ${end}%)`)
}

let playing = 0
const stop = () => { cancelAnimationFrame(playing); playing = 0; $('play').textContent = 'Play' }
$('play').onclick = () => {
  if (playing) return stop()
  const from = +$('idle').value >= 90 ? 0 : +$('idle').value, began = performance.now()
  $('play').textContent = 'Pause'
  let shown = -1
  const step = now => {
    const at = Math.min(90, Math.floor(from + (now - began) / 110))
    if (at !== shown) { shown = at; $('idle').value = at; drawLive() }
    if (at < 90) playing = requestAnimationFrame(step); else stop()
  }
  playing = requestAnimationFrame(step)
}
$('idle').oninput = () => { stop(); drawLive() }
for (const i of document.querySelectorAll('input[name=ttl]')) i.onchange = drawLive

$('send').onclick = () => {
  stop()
  const v = liveView(), m = Art.modelOf(v.mine), cost = Art.costOf(m, v), cold = v.mode === 'cold'
  session.spend += cost
  if (cold) session.rewrites += cost
  session.hit = cold ? 0 : 0.99
  session.miss = cold ? (v.live ? 'model changed' : `expired after ${v.ttl}`) : null
  session.held = session.mine
  session.tokens = Math.min(960_000, session.tokens + 2_000)
  session.fold = null
  $('idle').value = 0
  $('paid').textContent = cold
    ? `That message wrote the whole chat again: ${est(cost)}. The cache is warm again.`
    : `That message read the chat from the cache: ${est(cost)}. The clock starts over.`
  drawLive()
}

const modelRadios = (box, name, chosen, pick) => {
  box.innerHTML = FAMILIES.map(m => `<label><input type="radio" name="${name}" value="${m.id}" ${m.id === chosen ? 'checked' : ''}><span>${m.name}</span></label>`).join('')
  box.onchange = e => pick(e.target.value)
}

// ---------- From event to band ----------
const EVENTS = [
  { t: 'A session starts', n: 'session.start', to: ['windows', 'spend', 'tone'], say: 'The mod reads your usage, spend and theme once, and starts its timer.' },
  { t: 'You resume or clear', n: 'classic.SessionStart', to: ['cache', 'last', 'spend', 'fold'], say: 'Resuming estimates the cache from the time you were away. Clearing or compacting resets it, and folds the card back to its default.' },
  { t: 'You send a message', n: 'turn.step', to: ['cache', 'spend'], out: ['badge', 'card'], say: 'Each request restarts the cache clock. Its response shows whether the cache was missed.' },
  { t: 'The turn ends', n: 'turn.complete', to: ['cache', 'spend', 'last'], say: 'The final token counts and session cost are recorded.' },
  { t: 'Usage figures change', n: 'session.measure', to: ['windows', 'cache', 'spend'], say: 'Claude Code sends new figures, including the cache’s real expiry time.' },
  { t: 'You switch model', n: 'classic.PostModelSwitch', to: ['cache'], out: ['badge', 'card'], say: 'The cache belongs to the old model, so the band goes COLD before you send.' },
  { t: 'You change theme', n: 'config.set', to: ['tone'], say: 'The band swaps between its Linen and Charcoal canvases.' },
  { t: 'You press the chevron', n: 'the card’s button', to: ['fold'], say: 'Your choice holds until the cache flips between WARM and COLD.' },
  { t: 'Time passes', n: 'every 30 s, and at expiry', to: [], out: ['bars', 'badge', 'card'], say: 'Nothing new is stored. The band is redrawn so its countdowns stay true.' },
]
const STATE = [
  { k: 'windows', d: '7D and 5H usage', out: ['bars'] },
  { k: 'cache', d: 'expiry, size, model', out: ['ctx', 'badge', 'card'] },
  { k: 'last', d: 'last turn’s tokens', out: ['card'] },
  { k: 'spend', d: 'cost and re-writes', out: ['session', 'card'] },
  { k: 'fold', d: 'card open or not', out: ['card'] },
  { k: 'tone', d: 'light or dark', out: ['bars', 'ctx', 'session', 'badge', 'card'] },
]
const SEEN = [['bars', '7D and 5H bars'], ['ctx', 'CTX'], ['session', 'SESSION'], ['badge', 'WARM or COLD'], ['card', 'The card']]
let picked = 2

const drawPath = () => {
  const ev = EVENTS[picked], svg = $('path')
  const seen = new Set(ev.out ?? STATE.filter(s => ev.to.includes(s.k)).flatMap(s => s.out))
  const ey = i => 76 + i * 61, sy = i => 84 + i * 80, oy = i => 100 + i * 92
  const curve = (x1, y1, x2, y2) => `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`
  const quiet = [], lit = []
  const wire = (d, on) => (on ? lit : quiet).push(`<path class="wire ${on ? 'lit' : ''}" d="${d}"/>`)
  EVENTS.forEach((e, i) => {
    if (!e.to.length) return wire(`M270 ${ey(i) + 24}H790`, i === picked)
    e.to.forEach(k => wire(curve(270, ey(i) + 24, 420, sy(STATE.findIndex(s => s.k === k)) + 28), i === picked))
  })
  STATE.forEach((s, i) => wire(`M620 ${sy(i) + 28}H790`, ev.to.includes(s.k)))
  SEEN.forEach(([k], i) => wire(`M850 ${oy(i) + 28}H950`, seen.has(k)))
  const head = (x, a, b) => T(x, 20, a, { size: 18, c: 'b' }) + T(x, 42, b, { size: 14, c: 'm' })
  const node = (x, y, w, h, t, sub, c, attrs = '') =>
    `<g class="node ${c}" ${attrs}><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>${T(x + 14, y + (sub ? h / 2 - 3 : h / 2 + 6), t, { c: 'b' })}${sub ? T(x + 14, y + h / 2 + 15, sub, { size: 13 }) : ''}</g>`
  svg.innerHTML =
    head(0, 'What happens', 'register.tsx') + head(420, 'What it remembers', 'typed in types/index.d.ts') + head(790, 'Draw', 'ui.render') + head(950, 'What you see', 'drawn with art.ts') +
    quiet.join('') + lit.join('') +
    EVENTS.map((e, i) => node(0, ey(i), 270, 49, e.t, e.n, `pick ${i === picked ? 'lit' : ''}`, `role="button" tabindex="0" aria-pressed="${i === picked}" data-i="${i}"`)).join('') +
    STATE.map((s, i) => node(420, sy(i), 200, 56, s.k, s.d, ev.to.includes(s.k) ? 'lit' : 'idle')).join('') +
    `<g class="node lit"><rect x="790" y="76" width="60" height="537" rx="8"/><text class="b" font-size="16" text-anchor="middle" transform="translate(826 345) rotate(-90)">viewOf, planOf, cardSvg</text></g>` +
    SEEN.map(([k, t], i) => node(950, oy(i), 210, 56, t, '', seen.has(k) ? 'lit' : 'idle')).join('')
  $('path-say').textContent = ev.say
}
const pickEvent = target => {
  const g = target.closest('.pick')
  if (!g) return
  picked = +g.dataset.i
  drawPath()
  $('path').querySelector(`[data-i="${picked}"]`).focus({ preventScroll: true })
  if (still) return
  // One pulse along the lit wires, stage by stage.
  for (const w of $('path').querySelectorAll('.wire.lit')) {
    const n = w.getTotalLength(), x = w.getPointAtLength(0).x
    w.animate([{ strokeDasharray: `${n}`, strokeDashoffset: n }, { strokeDasharray: `${n}`, strokeDashoffset: 0 }], { duration: 320, delay: x < 400 ? 0 : x < 700 ? 280 : 520, fill: 'backwards', easing: 'ease-out' })
  }
}
$('path').onclick = e => pickEvent(e.target)
$('path').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickEvent(e.target) } }

// ---------- Price squares ----------
let priced = 'opus-5-6'
const drawPrice = () => {
  const m = Art.modelOf(priced), n = 245_000
  const items = [
    ['Warm', 'read it', Art.readCost(m, n), 'sage'],
    ['Cold', 'write it for 5 minutes', Art.writeCost(m, n, '5m'), 'teal'],
    ['Cold', 'write it for an hour', Art.writeCost(m, n, '1h'), 'teal'],
  ]
  const W = sized($('price'), 400, 250), small = W === 440, big = small ? 130 : 290
  const side = c => big * Math.sqrt(c / items[2][2]), xs = small ? [6, 118, 270] : [20, 330, 700], y = big + 20
  $('price').innerHTML = items.map(([t, d, c, hue], i) => {
    const s = side(c)
    return `<rect class="${hue}" x="${xs[i]}" y="${y - s}" width="${s}" height="${s}" rx="4"/>` + T(xs[i], y + 34, est(c), { size: small ? 22 : 26, c: 'b' }) + T(xs[i], y + 58, t, { size: small ? 15 : 17, c: 'b' }) + T(xs[i], y + 80, d, { size: small ? 14 : 17, c: 'm' })
  }).join('')
  $('price').setAttribute('aria-label', `${m.name}: ${items.map(([t, d, c]) => `${t}, ${d}, ${est(c)}`).join('. ')}.`)
}

// ---------- A miss ----------
const drawMiss = () => {
  const held = 245, fresh = 24, served = +$('served').value
  const again = held - served, missed = again >= held * 0.05 // MISS_AT
  const W = sized($('miss'), 300), unit = (W - 48) / (held + fresh), X = k => 20 + k * unit
  const inside = (k, s) => (k * unit > s.length * 9 + 24 ? s : k * unit > 62 ? `${k}k` : '')
  const bar = (a, b, y, c, o = 1) => (b > a ? `<rect class="${c}" fill-opacity="${o}" x="${X(a)}" y="${y}" width="${Math.max(0, X(b) - X(a) - 2)}" height="54" rx="4"/>` : '')
  const cost = Art.writeCost(Art.modelOf('opus-5-6'), again * 1000, '1h', (held + fresh) * 1000)
  const limit = X(held * 0.95)
  $('miss').innerHTML =
    T(20, 24, 'The last request left 245k tokens in the cache', { c: 'm', size: 17 }) + bar(0, held, 38, 'm', 0.45) +
    T(20, 134, 'This request', { c: 'm', size: 17 }) + bar(0, served, 148, 'sage') + bar(served, held, 148, 'amber') + bar(held, held + fresh, 148, 'm', 0.45) +
    `<path class="axis" d="M${limit} 100V212" stroke-dasharray="4 4"/>` + T(limit - 8, 114, '5% limit', { end: 1, c: 'm', size: 15 }) +
    T(X(0) + 14, 181, inside(served, `${served}k read`), { c: 'on b' }) + T(X(served) + 14, 181, inside(again, `${again}k written again`), { c: 'on b' }) +
    T(X(held + fresh), 228, '24k new', { c: 'm', size: 15, end: 1 }) +
    T(20, 272, missed ? `Miss: ${again}k written again, ${est(cost)}` : again ? `Not a miss: ${again}k is under the 5% limit` : 'No miss: everything was read back', { size: W === 440 ? 19 : 22, c: missed ? 'amber b' : 'sage b' })
  $('miss').setAttribute('aria-label', `${served}k tokens read, ${again}k written again, 24k new. ${missed ? 'Counted as a miss.' : 'Not a miss.'}`)
  $('served-out').textContent = `${served}k tokens`
}
$('served').oninput = drawMiss

// ---------- The forecast ----------
const G = { x: 70, y: 24, w: 1000, h: 370 }
const drawPace = () => {
  const W = sized($('pace'), 460, 350), small = W === 440
  G.x = small ? 58 : 70
  G.w = W - G.x - 30
  G.h = small ? 270 : 370
  const e = +$('elapsed').value, u = +$('used').value, name = radio('win'), L = LENGTH[name]
  const w = { name, used: u, reset: Math.round(L * (1 - e / 100)) }, out = runsOutIn(w)
  for (const L of LAYOUTS.slice(0, 4)) {
    $('pace-band').innerHTML = `<div class="row">${windowHtml(w, L)}</div>`
    const row = $('pace-band').firstElementChild
    if (row.scrollWidth <= row.clientWidth) break
  }
  const X = p => G.x + (p / 100) * G.w, Y = p => G.y + G.h - (p / 100) * G.h
  const hue = out === null ? 'ink' : 'amber'
  const end = u > 0 ? (e / u) * 100 : Infinity // when the pace reaches 100%, as a share of the window
  const [ex, ey] = end <= 100 ? [end, 100] : [100, u > 0 ? (u / e) * 100 : 0]
  $('pace').innerHTML =
    `<path class="amber" fill-opacity=".16" d="M${X(10)} ${Y(10 / 0.95)}L${X(95)} ${Y(100)}H${X(10)}Z"/>` +
    T(X(12), Y(100) + 24, 'The band warns', { size: 17, c: 'amber b' }) + T(X(98), Y(6), 'The band stays quiet', { size: 17, c: 'm', end: 1 }) +
    `<path class="axis" fill="none" d="M${G.x} ${G.y}V${G.y + G.h}H${G.x + G.w}V${G.y}"/>` +
    T(G.x - 10, Y(100) + 6, '100%', { end: 1, c: 'm', size: 15 }) + T(G.x - 10, Y(0), '0%', { end: 1, c: 'm', size: 15 }) +
    T(G.x, G.y + G.h + 30, 'Window opens', { c: 'm', size: 15 }) + T(G.x + G.w, G.y + G.h + 30, 'Resets', { end: 1, c: 'm', size: 15 }) +
    `<path d="M${X(0)} ${Y(0)}L${X(e)} ${Y(u)}" stroke="var(--${hue})" stroke-width="4"/>` +
    `<path d="M${X(e)} ${Y(u)}L${X(ex)} ${Y(ey)}" stroke="var(--${hue})" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round"/>` +
    (out !== null ? `<circle class="amber" cx="${X(ex)}" cy="${Y(100)}" r="7"/>` + (small ? '' : T(X(ex) + (ex > 80 ? -14 : 14), Y(100) + 24, `runs out in ~${fmtSpan(out)}`, { size: 17, c: 'amber b', end: ex > 80 })) : '') +
    `<g id="pace-dot"><circle cx="${X(e)}" cy="${Y(u)}" r="30" fill="transparent"/><circle cx="${X(e)}" cy="${Y(u)}" r="13" fill="var(--${hue})" stroke="var(--bg)" stroke-width="4"/></g>`
  $('pace').setAttribute('aria-label', `${u}% used after ${e}% of the window. ${out === null ? 'No warning.' : `On pace to run out in about ${fmtSpan(out)}.`}`)
  $('elapsed-out').textContent = fmtSpan((L * e) / 100)
  $('used-out').textContent = `${u}%`
}
$('elapsed').oninput = $('used').oninput = drawPace
for (const i of document.querySelectorAll('input[name=win]')) i.onchange = drawPace
const dragTo = ev => {
  const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform($('pace').getScreenCTM().inverse())
  $('elapsed').value = ((p.x - G.x) / G.w) * 100
  $('used').value = (1 - (p.y - G.y) / G.h) * 100
  drawPace()
}
$('pace').onpointerdown = ev => {
  if (!ev.target.closest('#pace-dot')) return
  ev.preventDefault()
  const up = () => { removeEventListener('pointermove', dragTo); removeEventListener('pointerup', up); removeEventListener('pointercancel', up) }
  addEventListener('pointermove', dragTo); addEventListener('pointerup', up); addEventListener('pointercancel', up)
}

// ---------- Fitting the space ----------
const drawFit = () => {
  const box = $('fit')
  box.style.width = `${$('width').value}%`
  const v = viewOf({ tokens: 245_000, held: 'opus-5-6', mine: 'opus-5-6', spend: 4.12, rewrites: 0, hit: 0.97, miss: null }, 6, '1h')
  const L = fitBand(box, [{ name: '7D', used: 29, reset: 81 * HOUR }, { name: '5H', used: 60, reset: 3 * HOUR }], v, false)
  box.querySelector('.fold').disabled = true
  $('fit-say').textContent = L.say
  $('width-out').textContent = `${Math.round(box.clientWidth)} px`
}
$('width').oninput = drawFit

// ---------- Files ----------
const drawFiles = () => {
  const F = { // x, bottom, height by lines of code, name, role
    plugin: [0, 300, 34, 'plugin.json', ['name and version']], hooks: [215, 300, 34, 'hooks.json', ['what to load']],
    register: [430, 300, 200, 'register.tsx', ['listens, remembers,', 'lays out the band']], art: [710, 300, 138, 'art.ts', ['colors, prices,', 'SVG drawings']],
    font: [990, 300, 34, 'font.ts', ['Inter, embedded']], types: [570, 60, 34, 'types/index.d.ts', ['']], test: [215, 160, 91, 'usage.test.tsx', ['']],
  }
  const W = { types: 190 }, w = k => W[k] ?? 160
  const arrow = d => `<path d="${d}" fill="none" stroke="var(--teal)" stroke-width="2.5" marker-end="url(#tip)"/>`
  $('files').innerHTML =
    `<defs><marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path class="teal" d="M0 0L10 5L0 10Z"/></marker></defs>` +
    arrow('M160 283H213') + arrow('M375 283H428') + arrow('M590 245H708') + arrow('M870 283H988') + arrow('M375 125H428') +
    arrow('M510 100V43H568') + arrow('M790 162V43H762') +
    Object.entries(F).map(([k, [x, b, h, name, role]]) => {
      const inside = k === 'types' || k === 'test'
      return `<rect x="${x}" y="${b - h}" width="${w(k)}" height="${h}" rx="6" fill="var(--${k === 'register' || k === 'art' ? 'ink' : 'muted'})"/>` +
        (inside ? T(x + 14, b - h + 23, name, { c: 'on b' }) : T(x, b + 28, name, { size: 18, c: 'b' }) + role.map((r, i) => T(x, b + 52 + i * 21, r, { size: 15, c: 'm' })).join(''))
    }).join('')
}

const drawAll = () => { drawLive(); drawPath(); drawPrice(); drawMiss(); drawPace(); drawFit(); drawFiles() }

setTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
document.querySelector(`input[name=theme][value=${P.tone}]`).checked = true
$('theme').onchange = e => { setTheme(e.target.value); drawAll() }
modelRadios($('models'), 'model', session.mine, id => { session.mine = id; drawLive() })
modelRadios($('price-models'), 'priced', priced, id => { priced = id; drawPrice() })
drawAll()
let resizing
addEventListener('resize', () => { cancelAnimationFrame(resizing); resizing = requestAnimationFrame(() => { drawLive(); drawFit(); drawPrice(); drawMiss(); drawPace() }) })
