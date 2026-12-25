// @vitest-environment jsdom
import { syncedConfig } from '@deepseek-ai/dsh-client-test-runtime'
import { apply as applyMenus, inject as injectMenus } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import {
  SlotTestRuntime, stubConfigForm, usePinnedBrowserLanguages,
} from '@deepseek-ai/dsh-client-test-runtime'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { createSnapshotStore, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { ShortcutFixedCommand } from '@deepseek-ai/dsh-client-shortcuts/client'
import * as uiPrimitives from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SessionId, SessionSeq } from '@deepseek-ai/dsh-session/types'
import {
  apply, inject, type ConversationInjected, type ConversationShellInjected, type ViewTab,
} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { InputBarInjected } from '../src/client/contract/slots.ts'
import type { MobileEnterRowInjected } from '../src/client/settings/MobileEnterRow.tsx'
import { MOBILE_ENTER_STORAGE_KEY } from '../src/client/settings/mobile-enter-preference.ts'

usePinnedBrowserLanguages('zh-CN')

const SID = 'session-1' as SessionId

async function bench(options: { declareConversation?: boolean } = {}) {
  const runtime = await SlotTestRuntime.create()
  const developerTools = createSnapshotStore(true)
  runtime.ctx.provide('uiWorkspace', {
    openWorkspace: vi.fn(async (_workspaceId: unknown, beforeOpen: (id: SessionId) => void) => {
      beforeOpen(SID)
    }),
    openSession: vi.fn(),
  } as never)
  const suggestionSettings = stubConfigForm<{ promptSuggestionsEnabled: boolean }>()
  const getConfig = vi.fn((id: string) => id === 'session-controller' ? suggestionSettings.scope : stubConfigForm().scope)
  runtime.ctx.provide('configForms', { developerTools: { enabled: developerTools }, get: getConfig } as never)
  const locale = new LocaleRuntime(runtime.ctx)
  runtime.ctx.provide('locale', locale)
  runtime.slots.installLocale(locale)
  const fixed = new Map<string, Omit<ShortcutFixedCommand, 'label'> & { label: string }>()
  runtime.ctx.provide('shortcuts', {
    catalog: createSnapshotStore([]),
    describeBinding: () => ({ keys: [] }),
    registerFixed(command: ShortcutFixedCommand) {
      fixed.set(command.id, { ...command, label: command.label() })
      return () => { fixed.delete(command.id) }
    },
    observeFixedInput: () => () => {},
  })
  await runtime.mount({ inject: [...injectMenus], apply: applyMenus }, syncedConfig({ resolutionTimeoutMs: 1000 }))
  if (options.declareConversation !== false) {
    await runtime.root.declare({
      'main': { kind: 'keyed', scope: 'root' },
      'settings.general.group.interaction.item': { kind: 'list', scope: 'root' },
      'plugins.akiyan': { kind: 'list', scope: 'root' },
    }, (_props: { renderSlot?: unknown }) => null)
  }
  const feature = await runtime.mount({ inject: [...inject], apply }, syncedConfig({ busyEnter: 'queue', maxConcurrentFileUploads: 2 }))
  if (options.declareConversation !== false) runtime.renderRoot()
  return { runtime, feature, developerTools, suggestionSettings, getConfig, fixed }
}

function entry(
  runtime: SlotTestRuntime,
  key: 'main.conversation' | 'conversation.session' | 'conversation.session.header',
) {
  return runtime.slots.entries(key)[0] as { store?: unknown } | undefined
}

describe('target-neutral Conversation apply wiring', () => {
  it('hands every Session header the same in-memory View pins without restoring saved choices', async () => {
    localStorage.setItem('dsh.slot.manual-order.conversation.view.v1', JSON.stringify({ unpinned: ['trajectory'] }))
    try {
      const b = await bench()
      const header = b.runtime.slots.entries('conversation.session.header')[0]!
      type PinHooks = {
        hooks: { entryPins: ObservableSnapshot<readonly string[]>; entryActions: ObservableSnapshot<boolean> }
        setPinned: (id: string, pinned: boolean) => void
      }
      const inject = header.inject as (sessionId: SessionId) => PinHooks
      const injected = inject(SID)
      const first = injected.hooks.entryPins
      expect(first.getSnapshot()).toEqual([])
      expect(inject('session-2' as SessionId).hooks.entryPins).toBe(first)
      injected.setPinned('timeline', false)
      expect(first.getSnapshot()).toEqual(['timeline'])
      const actions = injected.hooks.entryActions
      const changed = vi.fn()
      actions.subscribe(changed)
      expect(actions.getSnapshot()).toBe(false)
      b.runtime.slots.register({ name: 'conversation.session.header.views.actions', id: 'probe' }, (() => null) as never)
      expect(actions.getSnapshot()).toBe(true)
      await vi.waitFor(() => { expect(changed).toHaveBeenCalled() })
      await b.runtime.dispose()
    } finally {
      localStorage.clear()
    }
  })

  it('hides only the Trajectory View while developer tools are disabled and restores it when enabled', async () => {
    const b = await bench()
    const header = b.runtime.slots.entries('conversation.session.header')[0]!
    const source = (header.inject!() as { hooks: { conversationViews: ObservableSnapshot<readonly ViewTab[]> } }).hooks.conversationViews
    for (const id of ['chat', 'trajectory', 'probe']) {
      b.runtime.slots.register({ name: 'conversation.view', id, label: id }, (() => null) as never)
    }
    await vi.waitFor(() => { expect(source.getSnapshot().map(tab => tab.id)).toEqual(['chat', 'trajectory', 'probe']) })
    b.developerTools.set(false)
    expect(source.getSnapshot().map(tab => tab.id)).toEqual(['chat', 'probe'])
    b.developerTools.set(true)
    expect(source.getSnapshot().map(tab => tab.id)).toEqual(['chat', 'trajectory', 'probe'])
    await b.runtime.dispose()
  })
  it('waits for the layout-owned conversation declaration before registering its subtree', async () => {
    const b = await bench({ declareConversation: false })
    expect(b.runtime.slots.entries('main')).toHaveLength(0)
    expect(b.runtime.slots.entries('main.conversation')).toHaveLength(0)

    await b.runtime.root.declare({
      'main': { kind: 'keyed', scope: 'root' },
      'settings.general.group.interaction.item': { kind: 'list', scope: 'root' },
    }, (_props: { renderSlot?: unknown }) => null)
    b.runtime.renderRoot()
    expect(b.runtime.slots.entries('main').map(row => row.options.key)).toEqual(['conversation'])
    expect(b.runtime.slots.entries('main.conversation')).toHaveLength(1)
    const shell = b.runtime.slots.spec('main.conversation') as { inject: ConversationShellInjected }
    expect(shell.inject.openWorkspace).toBeTypeOf('function')
    expect(shell).toEqual({ kind: 'single', scope: 'session-maybe', inject: shell.inject })
    expect(b.runtime.factoryOf('conversation.content').slots)
      .toMatchObject({ views: { scope: 'session' } })
    expect(b.runtime.slots.entries('conversation.session')).toHaveLength(1)
    expect(b.runtime.slots.entries('conversation.session.header')).toHaveLength(1)
    expect(b.runtime.slots.spec('conversation.header')).toEqual({ kind: 'single', scope: 'session-maybe' })
    expect(b.runtime.slots.spec('conversation.header.leading')).toEqual({ kind: 'single', scope: 'root' })
    expect(b.runtime.slots.entries('conversation.composer.bar')).toHaveLength(1)
    await b.runtime.dispose()
  })

  it('provides both action and assembly services without installing Chat', async () => {
    const b = await bench()
    expect(b.runtime.ctx.get('conversation')).toBeDefined()
    expect(b.runtime.ctx.get('uiConversation')).toBeDefined()
    expect(b.runtime.slots.entries('conversation.view')).toHaveLength(0)
    await b.runtime.dispose()
  })

  it('owns shell slots and shares only the Conversation store', async () => {
    const b = await bench()
    const session = entry(b.runtime, 'conversation.session')
    const header = entry(b.runtime, 'conversation.session.header')
    expect(entry(b.runtime, 'main.conversation')?.store).toBeUndefined()
    expect(b.runtime.factoryOf('conversation.content').store).toBeUndefined()
    expect(session?.store).toBeDefined()
    expect(header?.store).toBe(session?.store)
    expect(b.runtime.slots.spec('conversation.composer'))
      .toEqual({ kind: 'chain', scope: 'session' })
    expect(b.runtime.slots.entries('settings.general.group.interaction.item').map(row => row.options.id))
      .toEqual(['composer-enter'])
    await b.runtime.dispose()
  })

  it('exposes the prompt-suggestion setting only in akiyan Plugins, even when previously set to off', async () => {
    const b = await bench()
    expect(b.getConfig).toHaveBeenCalledWith('session-controller')
    const ids = () => b.runtime.slots.entries('plugins.akiyan').map(row => row.options.id)
    expect(ids()).toEqual(['composer-mobile-enter'])
    b.suggestionSettings.publish({ status: 'ready', value: { promptSuggestionsEnabled: false }, writable: true })
    await vi.waitFor(() => {
      expect(ids()).toEqual(['composer-prompt-suggestions', 'composer-mobile-enter'])
    })
    b.suggestionSettings.publish({ status: 'unavailable' })
    await vi.waitFor(() => { expect(ids()).toEqual(['composer-mobile-enter']) })
    await b.runtime.dispose()
  })

  it('connects an existing composer to a late Session Remote only while suggestions are enabled', async () => {
    const b = await bench()
    onTestFinished(() => b.runtime.dispose())
    await b.runtime.sessions.add({ id: SID })
    using reference = b.runtime.sessions.retain(SID)
    const composer = b.runtime.slots.entries('conversation.composer.bar')[0]!
    const injectBar = composer.inject as (sessionId: SessionId) => InputBarInjected & Record<string, unknown>
    const { requestPromptSuggestion } = injectBar(reference.sessionId)
    const turnEndSeq = 7 as SessionSeq
    const { signal } = new AbortController()
    b.suggestionSettings.publish({ status: 'ready', value: { promptSuggestionsEnabled: true }, writable: true })
    expect(await requestPromptSuggestion!(turnEndSeq, signal)).toBeNull()

    const suggestPrompt = vi.fn(async () => ({ ok: true, value: 'Review the changes' }))
    b.runtime.remote.provideNamespaces({ session: { suggestPrompt } })
    await vi.waitFor(async () => {
      expect(await requestPromptSuggestion!(turnEndSeq, signal)).toBe('Review the changes')
    })
    expect(suggestPrompt).toHaveBeenCalledWith({ sessionId: SID, turnEndSeq }, signal)
    b.suggestionSettings.publish({ status: 'ready', value: { promptSuggestionsEnabled: false }, writable: true })
    expect(await requestPromptSuggestion!(turnEndSeq, signal)).toBeNull()
    expect(suggestPrompt).toHaveBeenCalledOnce()
  })

  it('shares mobile Enter with the composer and follows changes from other tabs only while mounted', async () => {
    const device = vi.spyOn(uiPrimitives, 'isMobileDevice').mockReturnValue(true)
    onTestFinished(() => { device.mockRestore() })
    const b = await bench()
    try {
      const row = b.runtime.slots.entries('plugins.akiyan').find(entry => entry.options.id === 'composer-mobile-enter')!
      const composer = b.runtime.slots.entries('conversation.composer.bar')[0]!
      const setting = row.inject!() as MobileEnterRowInjected & Record<string, unknown>
      const source = (composer.inject!() as InputBarInjected & Record<string, unknown>).hooks.mobileEnterSends
      expect(source).toBe(setting.hooks.mobileEnterSends)
      expect(source.getSnapshot()).toBe(false)
      expect(b.fixed.get('fixed.send')).toMatchObject({ label: '换行', keys: ['Enter'] })
      expect(setting.setEnabled(true)).toBe(true)
      expect(source.getSnapshot()).toBe(true)
      expect(b.fixed.get('fixed.send')).toMatchObject({ label: '发送消息', bindings: [{ code: 'Enter', modifiers: [] }] })

      localStorage.removeItem(MOBILE_ENTER_STORAGE_KEY)
      window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated' }))
      expect(source.getSnapshot()).toBe(true)
      window.dispatchEvent(new StorageEvent('storage', { key: MOBILE_ENTER_STORAGE_KEY }))
      expect(source.getSnapshot()).toBe(false)
      setting.setEnabled(true)
      localStorage.clear()
      window.dispatchEvent(new StorageEvent('storage'))
      expect(source.getSnapshot()).toBe(false)

      await b.feature.dispose()
      expect(b.runtime.slots.entries('plugins.akiyan')).toHaveLength(0)
      expect(b.fixed.has('fixed.send')).toBe(false)
      localStorage.setItem(MOBILE_ENTER_STORAGE_KEY, 'true')
      window.dispatchEvent(new StorageEvent('storage', { key: MOBILE_ENTER_STORAGE_KEY }))
      expect(source.getSnapshot()).toBe(false)
    } finally {
      localStorage.removeItem(MOBILE_ENTER_STORAGE_KEY)
      await b.runtime.dispose()
    }
  })

  it('binds a cached locale-aware View roster only to its shell entries', async () => {
    const b = await bench()
    await b.runtime.sessions.add({ id: SID })
    using reference = b.runtime.sessions.retain(SID)
    expect(b.runtime.ctx.uiSession.adapter.bindingSource(reference).getSnapshot().hooks.conversationViews).toBeUndefined()
    const header = b.runtime.slots.entries('conversation.session.header')[0]
    const source = (header?.inject?.() as {
      hooks: { conversationViews: ObservableSnapshot<readonly ViewTab[]> }
    } | undefined)?.hooks.conversationViews
    expect(source).toBeDefined()
    expect(source?.getSnapshot()).toBe(source?.getSnapshot())

    const disposeView = b.runtime.slots.register({
      name: 'conversation.view',
      id: 'probe',
      label: () => b.runtime.ctx.locale.getSnapshot().active,
    }, (() => null) as never)
    await vi.waitFor(() => {
      expect(source?.getSnapshot()).toEqual([{ id: 'probe', label: 'zh' }])
    })
    const chinese = source?.getSnapshot()

    b.runtime.ctx.locale.setLocale('en')
    expect(source?.getSnapshot()).toEqual([{ id: 'probe', label: 'en' }])
    expect(source?.getSnapshot()).not.toBe(chinese)

    disposeView()
    await vi.waitFor(() => { expect(source?.getSnapshot()).toEqual([]) })
    await b.runtime.dispose()
  })

  it('declares the workspace control\'s mark list and tells the control whether a mark is registered', async () => {
    const b = await bench()
    expect(b.runtime.slots.spec('conversation.hero.workspace.mark')).toEqual({ kind: 'list', scope: 'session', inline: true })
    const injected = b.runtime.factoryOf('conversation.content').inject as (sessionId: SessionId | undefined) => Record<string, unknown>
    const source = (sessionId: SessionId | undefined) => (injected(sessionId).hooks as ConversationInjected['hooks']).workspaceMark
    // One source for every occurrence and Session: the hook the renderer binds is cached by source identity.
    const marked = source(SID)
    expect(source(undefined)).toBe(marked)
    expect(marked.getSnapshot()).toBe(false)
    const changes = vi.fn()
    const unsubscribe = marked.subscribe(changes)

    // A plugin's mark, registered from its own fiber as a feature package registers one.
    const occupant = await b.runtime.mount({
      inject: ['slots'],
      apply: (ctx: typeof b.runtime.ctx) => {
        ctx.slots.inject('conversation.hero.workspace.mark', () => ctx.slots.register({
          name: 'conversation.hero.workspace.mark', id: 'probe',
        }, () => null))
      },
    })
    expect(marked.getSnapshot()).toBe(true)
    expect(changes).toHaveBeenCalled()
    expect(b.runtime.slots.entries('conversation.hero.workspace.mark').map(entry => entry.options.id)).toEqual(['probe'])

    // Disposing the occupant's fiber withdraws its mark, and the control hears of it.
    changes.mockClear()
    await occupant.dispose()
    expect(b.runtime.slots.entries('conversation.hero.workspace.mark')).toEqual([])
    expect(marked.getSnapshot()).toBe(false)
    expect(changes).toHaveBeenCalled()
    unsubscribe()
    await b.runtime.dispose()
  })

  it('removes services, entries, and declarations with the plugin fiber', async () => {
    const b = await bench()
    await b.feature.dispose()
    expect(b.runtime.ctx.get('conversation')).toBeUndefined()
    expect(b.runtime.ctx.get('uiConversation')).toBeUndefined()
    expect(b.runtime.slots.entries('main')).toHaveLength(0)
    expect(b.runtime.slots.entries('main.conversation')).toHaveLength(0)
    expect(b.runtime.slots.spec('main.conversation')).toBeUndefined()
    expect(b.runtime.slots.spec('conversation.view')).toBeUndefined()
    expect(b.runtime.slots.spec('conversation.hero.workspace.mark')).toBeUndefined()
    await b.runtime.dispose()
  })
})
