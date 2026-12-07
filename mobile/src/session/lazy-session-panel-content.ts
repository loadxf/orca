import { lazy } from 'react'

// Loads with the first sidebar place opened, so sessions that open none skip Source Control and Files code.
export const LazySessionPanelContent = lazy(() =>
  import('./SessionDockPanelContent').then((module) => ({
    default: module.SessionDockPanelContent
  }))
)
