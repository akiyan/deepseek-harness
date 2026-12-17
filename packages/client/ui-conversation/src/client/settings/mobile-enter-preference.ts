/** Browser-local opt-in to sending with Enter on mobile devices. */
import { createSnapshotStore, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'

/** Storage key shared by the composer preference and its cross-tab listener. */
export const MOBILE_ENTER_STORAGE_KEY = 'dsh.conversation.mobileEnterSends'

function readEnabled(): boolean {
  try {
    return localStorage.getItem(MOBILE_ENTER_STORAGE_KEY) === 'true'
  } catch (_error) {
    // Storage can be blocked; without an explicit opt-in, Enter never sends on mobile.
    return false
  }
}

interface MobileEnterPreference {
  readonly enabled: ObservableSnapshot<boolean>
  readonly refresh: () => void
  readonly setEnabled: (next: boolean) => boolean
}

/**
 * Share a browser-local preference for the lifetime of the conversation plugin.
 * @returns the observable preference, a read for storage events, and a write that reports whether storage accepted it.
 */
export function createMobileEnterPreference(): MobileEnterPreference {
  const enabled = createSnapshotStore(readEnabled())
  return {
    enabled,
    refresh: () => { enabled.set(readEnabled()) },
    setEnabled: (next: boolean): boolean => {
      try {
        localStorage.setItem(MOBILE_ENTER_STORAGE_KEY, String(next))
      } catch (_error) {
        return false
      }
      enabled.set(next)
      return true
    },
  }
}
