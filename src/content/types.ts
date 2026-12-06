/** A concept the trainer can name in an explanation and teach on request. */

export type Category =
  | 'shape' // tile efficiency and hand shape
  | 'wait' // waits
  | 'value' // yaku planning and hand value
  | 'riichi' // riichi and dama
  | 'call' // calling
  | 'defense' // defence and tile safety
  | 'reading' // reading opponents
  | 'judgement' // push/fold
  | 'score' // score and placement situation
  | 'table' // table vocabulary

export const CATEGORY_LABEL: Record<Category, string> = {
  shape: 'Tile efficiency and shape',
  wait: 'Waits',
  value: 'Yaku and hand value',
  riichi: 'Riichi and dama',
  call: 'Calling',
  defense: 'Defence and tile safety',
  reading: 'Reading opponents',
  judgement: 'Push or fold',
  score: 'Score and placement',
  table: 'Table vocabulary',
}

export interface TermExample {
  /** Tiles in notation: "23m 456p 77s", honors 1-7z = 東南西北白發中, 0 = red five. */
  tiles: string
  caption: string
}

export interface Term {
  /** Stable id used in explanation markup: {{genbutsu}}. Lower-case, hyphenated. */
  id: string
  /** Japanese, e.g. 現物. */
  jp: string
  /** Hepburn-style romaji as players write it, e.g. genbutsu. */
  romaji: string
  /** Two to six words of plain English, e.g. "a tile they already discarded". */
  en: string
  category: Category
  /** One sentence. */
  short: string
  /**
   * The explanation: short paragraphs separated by a blank line. May use
   * [[123m]] for tiles and {{other-id}} to link another term.
   */
  body: string
  examples?: TermExample[]
  /** How to spot at the table that this applies. */
  when?: string
  /** The mistake intermediate players make with it. */
  mistake?: string
  related: string[]
}
