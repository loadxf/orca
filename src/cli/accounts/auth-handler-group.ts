import type { HandlerGroup } from '../dispatch/handler-group-manifest'

export const AUTH_HANDLER_GROUP: HandlerGroup = {
  name: 'auth',
  keys: [
    'auth login',
    'auth check',
    'auth check-status',
    'auth enroll',
    'auth enrollment-status',
    'auth setup',
    'auth setup-status',
    'auth local-enroll',
    'auth local-enroll-status',
    'auth status',
    'auth logout'
  ],
  load: async () => (await import('./auth.js')).AUTH_HANDLERS
}
