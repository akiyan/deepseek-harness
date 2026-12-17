/** Real Exa settings page; credential and selection writes do not perform searches. */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright'
import { expect, it, onTestFinished, vi } from 'vitest'
import { launchWebScaffold, watchConsole } from './scaffold.ts'
import { newEnglishPage, saveFailureShot } from './support.ts'

it.each([{ name: 'Chromium', engine: chromium }, { name: 'WebKit', engine: webkit }])(
  'configures Exa without dispatching searches in $name', async ({ engine }) => {
    vi.stubEnv('EXA_API_KEY', '')
    onTestFinished(() => { vi.unstubAllEnvs() })
    let searches = 0
    const hostFetch = globalThis.fetch
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input.toString())
      if (url.hostname === 'api.exa.ai' || url.hostname === 'mcp.exa.ai') {
        searches++
        throw new Error('Settings must not send Exa requests')
      }
      return hostFetch(input, init)
    })
    onTestFinished(() => { fetch.mockRestore() })
    const scaffold = await launchWebScaffold({})
    onTestFinished(async () => { await scaffold.close() })
    const browser = await engine.launch()
    onTestFinished(async () => { await browser.close() })
    const page = await newEnglishPage(browser)
    const errors = watchConsole(page)
    try {
      await page.goto(scaffold.authenticatedUrl)
      await page.getByRole('navigation', { name: 'Global panels' }).getByRole('button', { name: 'Plugins', exact: true }).click()
      const panel = page.locator('[data-plugin-panel]')
      await panel.locator('[data-plugin-group="akiyan"]').getByRole('button', { name: 'View Exa search settings', exact: true }).click()
      await page.getByLabel('Results per search', { exact: true }).waitFor()
      await expect.poll(() => page.getByText('Anonymous MCP', { exact: true }).count()).toBe(1)
      await page.getByRole('switch', { name: 'Use Exa for web search', exact: true }).click()
      await page.getByLabel('Results per search', { exact: true }).fill('3')
      const key = page.getByLabel('API key', { exact: true })
      expect(await key.getAttribute('type')).toBe('text')
      expect(await key.getAttribute('autocomplete')).toBe('off')
      expect(await key.evaluate(input => getComputedStyle(input).getPropertyValue('-webkit-text-security'))).toBe('disc')
      await key.fill('test-exa-key')
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await expect.poll(() => page.getByText('REST API', { exact: true }).count()).toBe(1)
      await expect.poll(() => page.getByLabel('API key', { exact: true }).inputValue()).toBe('')
      const saved = await readFile(join(scaffold.harnessHome, 'profiles', 'scaffold', 'cordis.patch.yml'), 'utf8')
      expect(saved).toContain('searchProvider: exa')
      expect(saved).toContain('maxResults: 3')
      expect(saved).toContain('fetchProvider: http')
      expect(saved).not.toContain('test-exa-key')
      await page.getByRole('button', { name: 'Remove API key', exact: true }).click()
      await page.getByText('Anonymous MCP', { exact: true }).waitFor()
      await page.setViewportSize({ width: 390, height: 844 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      expect(searches).toBe(0)
      expect(errors.pageErrors).toEqual([])
    } catch (error) {
      await saveFailureShot(page, `exa-settings-${engine.name()}`)
      throw error
    }
  }, 90_000,
)
