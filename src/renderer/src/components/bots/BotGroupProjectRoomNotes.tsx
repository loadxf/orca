import { useTranslate } from '@/i18n/use-translate'
import { DialogDescription } from '@/components/ui/dialog'
import { MAX_PROJECT_BOTS } from '../../../../shared/fork-bots/fork-bots-settings-types'

/** Read by a locked member's row, so a screen reader hears why it cannot be unticked. */
export const IN_PROJECT_NOTE_ID = 'bot-group-in-project'

/** The project a room belongs to, in words; a project that has no name here is "this project". */
export function useProjectLabel(projectName: string | null): string {
  const t = useTranslate()
  return projectName || t('fork.bots.projectRoom.thisProject', 'this project')
}

/** What a project's room is: the dialog's description, and why its members cannot be unticked. */
export function BotGroupProjectRoomNotes({ project }: { project: string }): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <DialogDescription>
        {t(
          'fork.bots.projectRoom.membersNote',
          'This is the room for {{project}}. A bot you add here is added to the whole project, as in Project Settings, under Bots. Remove bots or change who answers there.',
          { project }
        )}
      </DialogDescription>
      <span id={IN_PROJECT_NOTE_ID} className="sr-only">
        {t(
          'fork.bots.projectRoom.inProjectWhy',
          'Already in the project. Remove it in Project Settings, under Bots.'
        )}
      </span>
    </>
  )
}

/** Said before Save: how many bots this adds to the project, and when no more fit. */
export function BotGroupProjectRoomAdds({
  project,
  added,
  full
}: {
  project: string
  added: number
  full: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  return (
    <>
      {added > 0 ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t(
            'fork.bots.projectRoom.addsToProject',
            'This adds {{count}} bots to {{project}} for the whole project, not only this room.',
            {
              count: added,
              project,
              defaultValue_one:
                'This adds {{count}} bot to {{project}} for the whole project, not only this room.'
            }
          )}
        </p>
      ) : null}
      {full ? (
        <p className="text-xs text-muted-foreground">
          {t('fork.bots.projectRoom.full', 'A project holds at most {{count}} bots.', {
            count: MAX_PROJECT_BOTS
          })}
        </p>
      ) : null}
    </>
  )
}
