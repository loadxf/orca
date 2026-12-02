// Plan 6.3 and 17 (A18): the owner's calendar for today, given to the assistant's outside chats.
import type { CalendarListView } from '../../shared/google/google-read-types'
import { googleApi } from '../google/google-api-client'
import { listCalendarEvents } from '../google/google-calendar-read'

/** Today's events on this computer's default Google account; a line saying why when there are none to show. */
export async function ownerCalendarToday(
  read: () => Promise<CalendarListView> = async () =>
    listCalendarEvents(await googleApi(undefined), { now: Date.now() })
): Promise<string> {
  try {
    const view = await read()
    if (view.events.length === 0) {
      return 'Nothing on your owner’s calendar today.'
    }
    return view.events
      .map(
        (event) => `- ${event.allDay ? 'all day' : `${event.start}–${event.end}`}: ${event.title}`
      )
      .join('\n')
  } catch {
    return 'Your owner’s calendar is not available here.'
  }
}
