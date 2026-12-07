import { createContext } from 'react'

/** The panel shows in the chat's sidebar in place of its list: its close reads as Back to that list,
 *  and the sidebar keeps the window's top inset, so the panel's screens don't add it again. */
export const DockCloseAsBackContext = createContext(false)
