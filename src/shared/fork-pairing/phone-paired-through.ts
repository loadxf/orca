/** How a phone came to be paired, when it was not paired from this Orca: a paired computer
 *  registered it, or its link was made in a terminal that computer opened. Either way that computer
 *  held its credential, so it never counts as yours (decision 40). */
export type PhonePairedThrough = {
  kind: 'added-by-computer' | 'link-from-computer-terminal'
  /** The paired computer's name as listed under remote access. */
  computer: string
}
