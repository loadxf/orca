/** Marking a phone or paired computer as the owner's, from the Orca window (decision 40). */
export type YourDeviceMarkResult =
  | { marked: true }
  | {
      marked: false
      /** Asked from outside the window's own page or dialog, or no window could ask. */
      reason: 'not-the-window' | 'not-eligible' | 'declined'
    }
