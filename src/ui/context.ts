import { createContext, useContext } from 'react'

export interface Ui {
  /** Open the glossary on a term. */
  openTerm: (id: string) => void
  /** Small numerals on 萬子 manzu. */
  numbers: boolean
}

export const UiContext = createContext<Ui>({ openTerm: () => {}, numbers: true })
export const useUi = (): Ui => useContext(UiContext)
