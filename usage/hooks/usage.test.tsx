import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On, SessionPromptCache } from 'claude-code'

import { MODELS, costOf, versionOf, writeCost } from './art'
import { runsOutIn, viewOf } from './register'

const HOUR = 3_600_000
const START = Date.parse('2026-10-21T12:00:00Z')

const band = (bodyColumns: number) =>
  ({
    plugin: 'usage',
    component: 'AbovePrompt',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns, scroll: { offset: 0, bodyRows: 20 }, view: {} },
  }) as const

/** The engine beneath the band: two windows (7D nearly spent), a 245k context on Opus, a dark theme. */
const world = (on: On, theme = 'dark', tokens = 245_000, promptCache?: () => SessionPromptCache) => {
  const clock = mock.clock(on, { now: START })
  const usage = {
    startedAt: START,
    context: { tokens, window: 1_000_000 },
    cost: { usd: 4.12 },
    rateLimits: [
      { kind: 'five_hour', percentUsed: 4, resetsAt: new Date(START + 4.5 * HOUR).toISOString() },
      { kind: 'seven_day', percentUsed: 90, resetsAt: new Date(START + 81 * HOUR).toISOString() },
      { kind: 'spend_limit', percentUsed: 10 },
    ],
  }
  on('session.usage', () => ({ value: promptCache ? { ...usage, promptCache: promptCache() } : usage }) as never)
  on('session.model', () => ({ value: 'claude-opus-5-5' }) as never)
  on('config.list', () => ({ value: [{ key: 'theme', label: 'Theme', kind: 'choice', value: theme, provider: { kind: 'engine' }, isLocked: false }] }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', () => ({ text: '' }))
  return clock
}

const reply = ($: Engine) =>
  $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer', usage: { model: 'claude-opus-5-5', input_tokens: 5_000, output_tokens: 800, cache_read_input_tokens: 230_000, cache_creation_input_tokens: 10_000 } } as never)

test('windows show what is left, 7D first, with LOW and reset times; the spend limit is left out', async ($, on) => {
  world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...band(160), surface })
    expect((await ui.find({ type: 'Text', text: /^ 10% left$/ }))?.text).toBe(' 10% left')
    expect((await ui.find({ type: 'Text', text: /LOW/ }))?.text).toBe(' LOW')
    expect((await ui.find({ type: 'Text', text: /resets 3d 9h/ }))?.text).toContain('resets 3d 9h')
    expect((await ui.find({ type: 'Text', text: /96% left/ }))?.text).toBe(' 96% left')
    expect(await ui.find({ type: 'Text', text: /SPEND/ })).toBeUndefined()
    // No reply yet: no cache, no button.
    expect(await ui.find({ type: 'Button', key: 'cache-fold' })).toBeUndefined()
    await ui.unmount()
  }
})

test('warm after a reply: folded, minutes left and the cached price; the chevron opens the card', async ($, on) => {
  const clock = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await reply($)
  await clock.advance(6 * 60_000)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...band(160), surface })
    expect((await ui.find({ type: 'Text', text: /m left$/ }))?.text).toBe(' 54m left')
    expect((await ui.find({ type: 'Text', text: /next/ }))?.text).toBe(' · ~$0.05 next')
    expect((await ui.find({ type: 'Button', key: 'cache-fold' }))?.props.label).toBe('∧')
    await ui.press({ key: 'cache-fold' })
    expect((await ui.find({ type: 'Button', key: 'cache-fold' }))?.props.label).toBe('∨')
    if (surface === 'terminal') {
      expect((await ui.find({ type: 'Text', text: /\(you\)/ }))?.text).toContain('Opus ~$0.05 (you)')
    } else {
      expect((await ui.findAll({ type: 'Svg' })).map(x => String(x.props.alt)).find(a => /Cache warm/.test(a))).toContain('Goes cold in 54 minutes')
    }
    await ui.press({ key: 'cache-fold' })
    await ui.unmount()
  }
})

test('cold after an hour: open, price first, and the choice to fold holds until it flips', async ($, on) => {
  const clock = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await reply($)
  await clock.advance(HOUR + 8 * 60_000)
  const ui = await $.ui.mount({ ...band(160), surface: 'desktop' })
  // Open: the card carries the price; the row leaves it to the card.
  expect((await ui.find({ type: 'Button', key: 'cache-fold' }))?.props.label).toBe('∨')
  expect((await ui.findAll({ type: 'Svg' })).map(x => String(x.props.alt)).find(a => /Cache cold/.test(a))).toContain('Opus: ~$1.96')
  await ui.press({ key: 'cache-fold' })
  // Folded: the row leads with the price, then the idle time.
  expect((await ui.find({ type: 'Button', key: 'cache-fold' }))?.props.label).toBe('∧')
  expect((await ui.find({ type: 'Text', text: /next$/ }))?.text).toBe(' ~$1.96 next')
  expect((await ui.find({ type: 'Text', text: /idle/ }))?.text).toBe(' · idle 1h 8m')
  // A tick later the fold still holds.
  await clock.advance(60_000)
  expect((await ui.find({ type: 'Button', key: 'cache-fold' }))?.props.label).toBe('∧')
  await ui.unmount()
})

test('narrow: windows stack and the cache stays on the same line; light theme draws on Linen', async ($, on) => {
  const clock = world(on, 'light')
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await reply($)
  await clock.advance(60_000)
  const ui = await $.ui.mount({ ...band(40), surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^resets 4h/ }))?.text).toBe('resets 4h 29m')
  expect((await ui.find({ type: 'Text', text: /^ WARM $/ }))?.props.backgroundColor).toBe('#4a6a3c')
  expect((await ui.find({ type: 'Box', key: 'block' }))).toBeDefined()
  expect(await ui.find({ type: 'Box', key: 'cache' })).toBeUndefined()
  await ui.unmount()
})

test('context fill and session spend sit on the row; ochre from 80%; the card adds hit rate and spend', async ($, on) => {
  const clock = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await reply($)
  await clock.advance(60_000)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...band(160), surface })
    expect((await ui.find({ type: 'Text', text: /^ 25%$/ }))?.text).toBe(' 25%')
    expect((await ui.find({ type: 'Text', text: /^~\$4\.12$/ }))?.text).toBe('~$4.12')
    await ui.press({ key: 'cache-fold' })
    if (surface === 'terminal') {
      expect((await ui.find({ type: 'Text', text: /read from cache/ }))?.text).toBe('94% read from cache')
    } else {
      expect((await ui.findAll({ type: 'Svg' })).map(x => String(x.props.alt)).find(a => /Cache warm/.test(a))).toContain('Last turn 94% read from cache. Session ~$4.12.')
    }
    await ui.press({ key: 'cache-fold' })
    await ui.unmount()
  }
})

test('context bar turns ochre at 80% full', async ($, on) => {
  const clock = world(on, 'dark', 820_000)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await reply($)
  await clock.advance(60_000)
  const ui = await $.ui.mount({ ...band(160), surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^ 82%$/ }))?.props.color).toBe('#e3a35e')
  await ui.unmount()
})

/** One main-thread request, answered with this split of its input. */
const step = async ($: Engine, turnId: string, model = 'claude-opus-5-6') => {
  for await (const _ of $.turn.step({ turnId, index: 0, model, messageCount: 1 } as never)) void _
}

const stepsAnswer = (on: On, usage: () => { model: string; read: number; write: number }) =>
  on('turn.step', async function* (_, e) {
    const u = usage()
    return {
      turnId: e.turnId, index: 0, answer: 'ok', toolUses: [], stopReason: 'end_turn',
      usage: { model: u.model, input_tokens: 0, output_tokens: 100, cache_read_input_tokens: u.read, cache_creation_input_tokens: u.write },
    } as never
  })

const complete = ($: Engine, turnId: string, model: string, read: number, write: number) =>
  $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId, reason: 'answer', usage: { model, input_tokens: 0, output_tokens: 100, cache_read_input_tokens: read, cache_creation_input_tokens: write } } as never)

const terminal = { ...band(160), surface: 'terminal' } as const

test('the engine\'s 5-minute cache goes cold at its own expiry, priced at the 5-minute write rate', async ($, on) => {
  const clock = world(on, 'dark', 245_000, () => ({ isWarm: true, ttl: '5m', expiresAt: START + 5 * 60_000, recacheTokens: 240_000 }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await reply($)
  const ui = await $.ui.mount(terminal)
  await clock.advance(4 * 60_000 + 50_000)
  expect((await ui.find({ type: 'Text', text: /m left$/ }))?.text).toBe(' 1m left')
  await clock.advance(10_000)
  // 240k tokens at Opus 5's $4 x 1.25, and the card opens by itself.
  expect((await ui.find({ type: 'Text', text: /next$/ }))?.text).toBe(' ~$1.20 next')
  expect(await ui.find({ type: 'Text', text: /5m cache/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /expired 0m ago/ })).toBeDefined()
  await ui.unmount()
})

test('a miss inside the hour is counted and named; only what the cache had held is priced', async ($, on) => {
  let answer = { model: 'claude-opus-5-6', read: 0, write: 200_000 }
  let causes: SessionPromptCache['lastMissCauses']
  const clock = world(on, 'dark', 245_000, () => ({ isWarm: true, ttl: '1h', expiresAt: START + 2 * HOUR, lastMissCauses: causes }))
  stepsAnswer(on, () => answer)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await step($, 't1')
  await complete($, 't1', answer.model, 0, 200_000)
  const ui = await $.ui.mount(terminal)
  await ui.press({ key: 'cache-fold' })
  // The first write of a chat is no miss.
  expect(await ui.find({ type: 'Text', text: /missed|re-writes/ })).toBeUndefined()

  // Ten minutes on, the tools changed: 200k written again, 10k new.
  await clock.advance(10 * 60_000)
  answer = { model: 'claude-opus-5-6', read: 0, write: 210_000 }
  causes = ['tools_changed']
  await step($, 't2')
  await complete($, 't2', answer.model, 0, 210_000)
  expect((await ui.find({ type: 'Text', text: /missed/ }))?.text).toBe(' · missed: tools changed')
  expect((await ui.find({ type: 'Text', text: /re-writes/ }))?.text).toBe(' · ~$1.60 from cache re-writes')

  // The next turn reads it all: the miss leaves the card, its cost stays.
  answer = { model: 'claude-opus-5-6', read: 210_000, write: 5_000 }
  await step($, 't3')
  await complete($, 't3', answer.model, 210_000, 5_000)
  expect(await ui.find({ type: 'Text', text: /missed/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /re-writes/ }))?.text).toBe(' · ~$1.60 from cache re-writes')
  await ui.unmount()
})

test('without the engine\'s cache figures, a lapsed hour is still a miss', async ($, on) => {
  let answer = { model: 'claude-opus-5-6', read: 0, write: 100_000 }
  const clock = world(on)
  stepsAnswer(on, () => answer)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await step($, 't1')
  await complete($, 't1', answer.model, 0, 100_000)
  await clock.advance(HOUR + 60_000)
  await step($, 't2')
  await complete($, 't2', answer.model, 0, 100_000)
  const ui = await $.ui.mount(terminal)
  await ui.press({ key: 'cache-fold' })
  expect((await ui.find({ type: 'Text', text: /missed/ }))?.text).toBe(' · missed: expired after 1h')
  await ui.unmount()
})

test('switching model prices the next message as a re-write before it is sent', async ($, on) => {
  world(on)
  on('classic.PostModelSwitch', () => ({}) as never)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await reply($)
  await $.classic.PostModelSwitch({ hook_event_name: 'PostModelSwitch', from_model: 'claude-opus-5-5', to_model: 'claude-sonnet-5-6', source: 'command' } as never)
  const ui = await $.ui.mount(terminal)
  expect((await ui.find({ type: 'Text', text: /next$/ }))?.text).toBe(' ~$0.98 next')
  expect(await ui.find({ type: 'Text', text: /^ · model changed$/ })).toBeDefined()
  await ui.unmount()
})

test('a resumed session whose cache lapsed within the hour had the 5-minute one', async ($, on) => {
  world(on)
  on('classic.SessionStart', () => ({}) as never)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.classic.SessionStart({ hook_event_name: 'SessionStart', source: 'resume', model: 'claude-opus-5-6', seconds_since_last_response: 1200, context_tokens: 100_000, prompt_cache_likely_expired: true } as never)
  const ui = await $.ui.mount(terminal)
  expect((await ui.find({ type: 'Text', text: /next$/ }))?.text).toBe(' ~$0.50 next')
  await ui.unmount()
})

test('prices: by version, by lifetime, by Haiku\'s prompt tier, and none for an unknown version', () => {
  expect(versionOf('claude-opus-5-6[1m]')).toBe('opus-5-6')
  expect(versionOf('us.anthropic.claude-haiku-4-5-20251001-v1:0')).toBe('haiku-4-5')
  expect(versionOf('claude-opus-5-20260101')).toBe('opus-5')
  const haiku = MODELS.find(m => m.id === 'haiku-5-5')!
  expect(writeCost(haiku, 100_000, '1h').toFixed(4)).toBe('0.0200')
  expect(writeCost(haiku, 200_000, '1h').toFixed(4)).toBe('0.2000')
  const facts = { lastAt: START, tokens: 200_000, window: 1_000_000, model: 'claude-opus-5-6' }
  const v = viewOf(facts, START + 60_000)!
  const price = (id: string) => costOf(MODELS.find(m => m.id === id)!, v)
  // Warm: this model reads, every other writes the chat afresh.
  expect(price('opus-5-6').toFixed(4)).toBe('0.0400')
  expect(price('sonnet-5-6').toFixed(4)).toBe('0.8000')
  expect(MODELS.find(m => m.id === viewOf({ ...facts, model: 'claude-opus-9-1' }, START)!.mine)).toBeUndefined()
})

test('a window on pace to run out early says when; one that lasts stays quiet', async ($, on) => {
  world(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  // 7D: 90% used in 87 of 168 hours, so the last 10% lasts 9h 40m. 5H: 4% used.
  for (const columns of [200, 60]) {
    const ui = await $.ui.mount({ ...band(columns), surface: 'terminal' })
    const found = await ui.findAll({ type: 'Text', text: /^ · out in/ })
    expect(found.map(x => x.text).join('|')).toBe(' · out in ~9h 40m')
    expect(found[0]?.props.color).toBe('#e3a35e')
    await ui.unmount()
  }
})

test('a forecast takes the reset time\'s place before it breaks the row', async ($, on) => {
  world(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await reply($)
  const ui = await $.ui.mount(terminal)
  expect(await ui.find({ type: 'Text', text: /^ · out ~9h 40m$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /3d 9h/ })).toBeUndefined()
  // Still the one-row form; stacked writes "25% full".
  expect(await ui.find({ type: 'Text', text: /^ 25%$/ })).toBeDefined()
  await ui.unmount()
})

test('the forecast: average pace, and quiet when early, spent, stale or close to the reset', () => {
  /** A 5-hour window this many minutes in. */
  const at = (minutes: number, percentUsed: number) =>
    runsOutIn({ kind: 'five_hour', percentUsed, resetsAt: new Date(START + 5 * HOUR - minutes * 60_000).toISOString() }, START)
  expect(at(120, 60)).toBe(80 * 60_000)
  expect(at(120, 40)).toBe(null) // lasts exactly to the reset
  expect(at(120, 41)).toBe(null) // runs out 7 minutes early: too close to call
  expect(at(20, 50)).toBe(null) // too soon to tell
  expect(at(60, 9)).toBe(null)
  expect(at(120, 100)).toBe(null) // already spent
  expect(at(301, 60)).toBe(null) // already reset
  expect(runsOutIn({ kind: 'five_hour', percentUsed: 60 }, START)).toBe(null)
})
