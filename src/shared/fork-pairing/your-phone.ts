/** Marking a phone as the owner's, from the Orca window (decision 40). */
export type YourPhoneMarkResult =
  | { marked: true }
  | {
      marked: false
      /** Asked from outside the window's own page or dialog, or no window could ask. */
      reason: 'not-the-window' | 'not-eligible' | 'declined'
    }
