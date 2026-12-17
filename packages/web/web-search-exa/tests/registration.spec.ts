/** Real web seam registration and disposal, without search traffic. */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import LocalCredentialProvider from '@deepseek-ai/dsh-credentials-local'
import WebRuntime from '@deepseek-ai/dsh-web'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import * as plugin from '../src/index.ts'

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

it('registers Exa for search without replacing fetch and retracts with its fiber', async () => {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  await ctx.plugin(WebRuntime, {})
  const fiber = ctx.plugin(plugin, {})
  await fiber
  expect(ctx.web.listProviders().search.map(provider => provider.id)).toEqual(['exa'])
  expect(ctx.web.listProviders().fetch).toEqual([])
  await fiber.dispose()
  expect(ctx.web.listProviders().search).toEqual([])
})

it('resolves the stored key before the launch environment on each search', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dsh-exa-credential-'))
  const ctx = new Context()
  onTestFinished(async () => {
    try { await ctx.fiber.dispose() } finally { await rm(directory, { recursive: true, force: true }) }
  })
  vi.stubEnv('EXA_API_KEY', 'test-launch-key')
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ results: [] }))
  vi.stubGlobal('fetch', fetch)
  await ctx.plugin(WebRuntime, { searchProvider: 'exa' }).await()
  await ctx.plugin(plugin, { baseURL: 'https://api.exa.test' }).await()
  await ctx.web.search({ query: 'from environment' })

  const ref = credentialRef('EXA_API_KEY')
  await ctx.plugin(LocalCredentialProvider, { path: join(directory, '.credentials.yaml'), watch: false }).await()
  await ctx.credentials.set(ref, 'test-stored-key')
  await ctx.web.search({ query: 'from store' })
  await ctx.credentials.unset(ref)
  await ctx.web.search({ query: 'back to environment' })

  expect(fetch.mock.calls.map(([, init]) => new Headers(init?.headers).get('x-api-key')))
    .toEqual(['test-launch-key', 'test-stored-key', 'test-launch-key'])
})
