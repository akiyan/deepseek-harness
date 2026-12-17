/** Plain Enter and its browser-local opt-in through the shipped Web composition. */
import { chromium, devices, webkit, type BrowserContextOptions, type BrowserType, type Page } from 'playwright'
import { describe, expect, it, onTestFinished } from 'vitest'
import { LlmAdapter, type StreamChunk } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { launchWebScaffold, watchConsole, webSnapshotMode } from './scaffold.ts'
import { connectFreshWorkspace, revealNavigationDrawer, startWithSessionPanelHidden, writeComposerDraft } from './support.ts'

const PROVIDER = 'mobile-enter-test'
const MODEL = 'mobile-enter-model'
const REPLY = 'Draft received.'
const FIRST_LINE = 'First draft line'
const SECOND_LINE = 'Second draft line'
const MULTILINE = `${FIRST_LINE}\n${SECOND_LINE}`
const OPTED_IN = 'Send via Enter with the switch on'
const RELOADED = 'Send via Enter after a reload'
const EDITABLE_COMPOSER = '[data-composer-input][contenteditable="true"]'

class MobileEnterAdapter extends LlmAdapter {
  override async listModels(provider: string) { return [{ provider, id: MODEL, name: MODEL }] }

  override async *stream(): AsyncIterable<StreamChunk> {
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text: REPLY }
    yield { type: 'block-end', index: 0, block: { type: 'text', text: REPLY } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}

/** Open the isolated Web client and collect messages that actually reach the Host. */
async function setup(engine: BrowserType, options: BrowserContextOptions) {
  const scaffold = await launchWebScaffold()
  onTestFinished(() => scaffold.close())
  scaffold.ctx.effect(() => scaffold.ctx.llm.registerAdapter([PROVIDER], new MobileEnterAdapter()))
  await scaffold.ctx.agentDefaultModel.saveSelection({ provider: PROVIDER, model: MODEL })

  const submitted: SessionEvent<'user/message'>['data']['content'][] = []
  const stopObserving = scaffold.ctx.on('session/event', (_session, event) => {
    if (event.type === 'user/message' && event.data.source.kind === 'user') submitted.push(event.data.content)
  })
  onTestFinished(() => { stopObserving() })

  const browser = await engine.launch()
  onTestFinished(() => browser.close())
  const openBrowserPage = async () => {
    const page = await browser.newPage({ ...options, locale: 'en-US' })
    await startWithSessionPanelHidden(page)
    const console = watchConsole(page)
    await page.goto(scaffold.authenticatedUrl)
    return { page, console }
  }
  const { page, console } = await openBrowserPage()
  await connectFreshWorkspace(page, scaffold.workspaceCwd, 'mobile-enter')
  return { scaffold, page, console, openBrowserPage, submitted }
}

/** Open the akiyan built-in plugin detail through the sidebar. */
async function openMobileEnterSettings(page: Page) {
  await revealNavigationDrawer(page, 'en')
  const nav = page.getByRole('navigation', { name: 'Global panels', exact: true })
  await nav.getByRole('button', { name: 'Plugins', exact: true }).click()
  const panel = page.locator('[data-plugin-panel]')
  const group = panel.locator('[data-plugin-group="akiyan"]')
  await group.getByRole('heading', { name: 'akiyan built-in plugin settings', exact: true }).waitFor()
  await group.getByRole('button', { name: 'View Mobile Enter key', exact: true }).click()
  await panel.getByRole('heading', { name: 'Mobile Enter key', exact: true }).waitFor()
  const toggle = panel.getByRole('switch', { name: 'Send with Enter', exact: true })
  await toggle.waitFor()
  return toggle
}

describe.skipIf(webSnapshotMode() === 'record')('mobile Enter preference', () => {
  it.each([
    { name: 'Android Chromium phone at desktop width', engine: chromium, options: { ...devices['Pixel 7'], viewport: { width: 1280, height: 900 } } },
    { name: 'Android Chromium tablet', engine: chromium, options: devices['Galaxy Tab S9 landscape'] },
    { name: 'WebKit iPhone in dark mode', engine: webkit, options: { ...devices['iPhone 13'], colorScheme: 'dark' as const } },
  ])('inserts a newline by default and restores Enter to send after opting in on $name', async ({ engine, options }) => {
    const { scaffold, page, console, openBrowserPage, submitted } = await setup(engine, options)
    const input = page.locator(EDITABLE_COMPOSER)
    await expect.poll(() => input.getAttribute('enterkeyhint')).toBe('enter')
    await writeComposerDraft(page, input, FIRST_LINE)
    await input.press('Enter')
    await page.keyboard.type(SECOND_LINE)
    await expect.poll(() => input.innerText()).toBe(MULTILINE)
    expect(submitted).toEqual([])

    const [sessionId] = await Promise.all([
      scaffold.whenTurnSettled(),
      page.getByRole('button', { name: 'Send message', exact: true }).tap(),
    ])
    expect(submitted).toEqual([[{ type: 'text', text: MULTILINE }]])

    const toggle = await openMobileEnterSettings(page)
    expect(await toggle.getAttribute('aria-checked')).toBe('false')
    await toggle.tap()
    await expect.poll(() => toggle.getAttribute('aria-checked')).toBe('true')
    await revealNavigationDrawer(page, 'en')
    await page.locator(`[data-row-key="session:${sessionId}"]`).tap()
    await input.waitFor()
    expect(await input.getAttribute('enterkeyhint')).toBe('send')
    await writeComposerDraft(page, input, OPTED_IN)
    const [optedInSessionId] = await Promise.all([scaffold.whenTurnSettled(), input.press('Enter')])
    expect(optedInSessionId).toBe(sessionId)

    await page.reload()
    await input.waitFor()
    expect(await input.getAttribute('enterkeyhint')).toBe('send')
    await writeComposerDraft(page, input, RELOADED)
    const [reloadedSessionId] = await Promise.all([scaffold.whenTurnSettled(), input.press('Enter')])
    expect(reloadedSessionId).toBe(sessionId)
    expect(submitted).toEqual([
      [{ type: 'text', text: MULTILINE }],
      [{ type: 'text', text: OPTED_IN }],
      [{ type: 'text', text: RELOADED }],
    ])

    // Browser.newPage creates a separate context, but both pages use the same Host.
    const fresh = await openBrowserPage()
    const freshToggle = await openMobileEnterSettings(fresh.page)
    expect(await freshToggle.getAttribute('aria-checked')).toBe('false')
    expect(console.pageErrors).toEqual([])
    expect(fresh.console.pageErrors).toEqual([])
  })

  it('still sends on a narrow touchscreen desktop browser', async () => {
    const { scaffold, page, console, submitted } = await setup(chromium, { viewport: { width: 390, height: 844 }, hasTouch: true })
    const input = page.locator(EDITABLE_COMPOSER)
    expect(await input.getAttribute('enterkeyhint')).toBeNull()
    await writeComposerDraft(page, input, FIRST_LINE)
    await Promise.all([scaffold.whenTurnSettled(), input.press('Enter')])
    expect(submitted).toEqual([[{ type: 'text', text: FIRST_LINE }]])
    expect(console.pageErrors).toEqual([])
  })
})
