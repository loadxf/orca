import { randomUUID } from 'node:crypto'

// Only sends accepted by this running host can bind a live verified turn.
export const ownerReceiptIncarnation = randomUUID()
