import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { botTarget } from '@/lib/bot-hosts'
import type { BotSoulView } from '../../../../../shared/bots/bot-soul-view'
import { ORCA_EDITOR_FILE_SAVED_EVENT } from '@/components/editor/autosave/editor-autosave'
import { BotSoulPreview } from './BotSoulPreview'
import { readBotSoul, type BotHome } from './bot-home-files'

type Draft = { text: string; snapshot: BotSoulView }

export function BotSoulEditor({
  home,
  onOpenAsFile
}: {
  home: BotHome
  onOpenAsFile?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [view, setView] = useState<BotSoulView | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [readError, setReadError] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [saving, setSaving] = useState(false)
  const readTicket = useRef(0)
  const local = botTarget(home.bot).kind === 'local'
  const refresh = useCallback(
    async (retry = false) => {
      const ticket = ++readTicket.current
      try {
        const next = await readBotSoul(home, retry)
        if (ticket === readTicket.current) {
          setView(next)
          setReadError(false)
        }
      } catch {
        if (ticket === readTicket.current) {
          setView(null)
          setReadError(true)
        }
      }
    },
    [home]
  )
  useEffect(() => {
    const reread = () => void refresh()
    const stop = window.api.forkBots.onChanged(reread)
    window.addEventListener('focus', reread)
    window.addEventListener(ORCA_EDITOR_FILE_SAVED_EVENT, reread)
    reread()
    return () => {
      stop()
      readTicket.current += 1
      window.removeEventListener('focus', reread)
      window.removeEventListener(ORCA_EDITOR_FILE_SAVED_EVENT, reread)
    }
  }, [refresh])
  const approved = view?.approved
  const mismatch = Boolean(view?.disk && view.disk.text !== (approved?.text ?? null))
  const canEdit = local && !!view?.storeAvailable && !!view.disk
  const stale =
    !!draft &&
    (!view?.disk ||
      draft.snapshot.approved?.revision !== view.approved?.revision ||
      draft.snapshot.disk?.signature !== view.disk.signature ||
      draft.snapshot.disk?.text !== view.disk.text)
  const review = (text: string) => {
    if (view && canEdit) {
      setSaveError(false)
      setDraft({ text, snapshot: view })
    }
  }
  const approve = async () => {
    if (!draft?.snapshot.disk || !canEdit || stale || saving) {
      return
    }
    setSaving(true)
    setSaveError(false)
    try {
      const saved = await window.api.forkBots.saveSoul({
        botId: home.bot.id,
        content: draft.text,
        revision: draft.snapshot.approved?.revision ?? null,
        diskSignature: draft.snapshot.disk.signature
      })
      if (saved.ok) {
        setDraft(null)
      } else {
        setSaveError(true)
      }
    } catch {
      setSaveError(true)
    }
    await refresh()
    setSaving(false)
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <section
        aria-label={t('bots.soul.active', 'Approved SOUL')}
        className="rounded-md border border-border p-3"
      >
        <h3 className="mb-2 text-sm font-medium">{t('bots.soul.active', 'Approved SOUL')}</h3>
        {approved ? (
          approved.text ? (
            <BotSoulPreview content={approved.text} />
          ) : (
            <p className="text-xs text-muted-foreground">
              {t('bots.soul.empty', 'The approved SOUL is empty.')}
            </p>
          )
        ) : (
          <p
            role={view || readError ? 'alert' : 'status'}
            className="text-xs text-muted-foreground"
          >
            {view || readError
              ? t(
                  'bots.soul.unavailable',
                  'Approved SOUL unavailable. Retry, or review and approve a version on the computer that runs this bot.'
                )
              : t('bots.settingsView.reading', 'Reading {{file}}…', { file: 'SOUL.md' })}
          </p>
        )}
      </section>
      {!local && (
        <p className="text-xs text-muted-foreground">
          {t(
            'bots.soul.editor.localHostRequired',
            'Save the final SOUL in the Orca window on the computer that runs this bot.'
          )}
        </p>
      )}
      {view && !view.disk && (
        <p role="alert" className="text-xs text-destructive">
          {t(
            'bots.soul.draftUnreadable',
            'Orca could not read the disk file. Check that SOUL.md is accessible UTF-8 text, then retry.'
          )}
        </p>
      )}
      {mismatch && (
        <details className="rounded-md border border-border p-3">
          <summary className="cursor-pointer text-sm font-medium">
            {t('bots.soul.diskDraft', 'Unapproved version on disk')}
          </summary>
          <p className="mt-2 text-xs text-muted-foreground">
            {t(
              'bots.soul.draftInactive',
              'The disk version is inactive. Compare it with the approved text above before applying any changes.'
            )}
          </p>
          <pre className="scrollbar-editor mt-2 max-h-72 overflow-auto whitespace-pre-wrap font-mono text-xs">
            {view?.disk?.text ?? t('bots.soul.noDiskFile', 'SOUL.md is missing on disk.')}
          </pre>
        </details>
      )}
      {draft ? (
        <div className="space-y-2">
          <Textarea
            aria-label={t('bots.soul.finalDraft', 'Final SOUL to approve')}
            value={draft.text}
            rows={12}
            disabled={saving}
            onChange={(event) => setDraft({ ...draft, text: event.target.value })}
          />
          {view?.storeAvailable !== false && (stale || saveError) && (
            <p role="alert" className="text-xs text-destructive">
              {t(
                'bots.soul.saveConflict',
                'SOUL was not saved. Retry the read and review the latest version before approving again.'
              )}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={stale || saving || !canEdit}
              onClick={(event) => {
                if (event.nativeEvent.isTrusted) {
                  void approve()
                }
              }}
            >
              {saving
                ? t('settings.bots.saving', 'Saving…')
                : t('bots.soul.approve', 'Approve and save SOUL')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() => setDraft(null)}
            >
              {t('bots.soul.discardReview', 'Discard review')}
            </Button>
            {local && view?.storeAvailable === false && (
              <Button type="button" size="sm" variant="ghost" onClick={() => void refresh(true)}>
                {t('settings.bots.retry', 'Retry')}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => review(approved?.text ?? '')}
            >
              {t('bots.soul.editApproved', 'Edit approved text')}
            </Button>
          )}
          {canEdit && mismatch && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => review(view?.disk?.text ?? '')}
            >
              {t('bots.soul.reviewDisk', 'Review disk version')}
            </Button>
          )}
          {onOpenAsFile && (
            <Button type="button" size="sm" variant="ghost" onClick={onOpenAsFile}>
              {t('bots.settingsView.openAsFile', 'Open as file')}
            </Button>
          )}
          {(readError || (view && (!approved || !view.disk))) && (
            <Button type="button" size="sm" variant="ghost" onClick={() => void refresh(true)}>
              {t('settings.bots.retry', 'Retry')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
