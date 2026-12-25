/** akiyan plugin settings control for mobile Enter behavior. */
import { useCallback, useId, useState } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './EnterBehaviorRow.module.css'

/** Browser preference shared with the composer, plus its immediate-save action. */
export interface MobileEnterRowInjected {
  hooks: { mobileEnterSends: ObservableSnapshot<boolean> }
  setEnabled: (enabled: boolean) => boolean
}

type Props = PropsRuntime<'plugins.akiyan'> & PropsLocale<'settings.mobileEnter'> & InjectFace<MobileEnterRowInjected>

/**
 * Render the card summary or the setting's switch on its detail page.
 * @param props - Plugin view, browser preference and writer, and localized copy.
 * @returns the summary or the switch and its description.
 */
export function MobileEnterRow({ view, useMobileEnterSends, setEnabled, t }: Props) {
  const enabled = useMobileEnterSends(value => value)
  const [saveFailed, setSaveFailed] = useState(false)
  const details = useId()
  const onChange = useCallback((next: boolean): void => { setSaveFailed(!setEnabled(next)) }, [setEnabled])
  if (view === 'summary') return t('summary')
  const label = t('toggle')
  return (
    <div className={css.row}>
      <div className={css.rowText}>
        <div className={css.title}>{label}</div>
        <div id={details} className={css.suggestionDesc}>{t('description')}</div>
        {saveFailed && <div className={css.suggestionDesc} role="alert">{t('saveFailed')}</div>}
      </div>
      <Switch label={label} describedBy={details} checked={enabled} onChange={onChange} />
    </div>
  )
}
