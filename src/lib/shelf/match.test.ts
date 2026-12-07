import { describe, expect, it } from 'vitest'
import { fuzzyContains, judge, readTokens, type Candidate } from './match'

const c = (title: string, author: string, alt: string[] = []): Candidate => ({ key: title, title, author, authors: [author], altTitles: alt })

describe('lettura dei dorsi', () => {
  it('tiene solo le parole plausibili', () => {
    expect(readTokens('| IL BARONE RAMPANTE\\LO CALVINO')).toEqual(['barone', 'rampante', 'calvino'])
    expect(readTokens('ONIATY) 3NOANVAa 7 | ][')).toEqual(['oniaty'])
  })

  it('trova il titolo anche con qualche errore', () => {
    expect(fuzzyContains('lastoriainfinimchaelende', 'lastoriainfinita')).toBeGreaterThan(0.85)
    expect(fuzzyContains('momomichaelende', 'sapiens')).toBeLessThan(0.5)
  })

  it('riconosce un libro quando titolo e autore sono sul dorso', () => {
    const v = judge('LA STORIA INFINIMCHAEL ENDE |', [c('La storia infinita', 'Michael Ende', ['Die unendliche Geschichte']), c('Amore... una Storia Infinita', 'Giorgio Bruno')])
    expect(v.status).toBe('ok')
    if (v.status === 'ok') expect(v.match.title).toBe('La storia infinita')
  })

  it('un titolo corto senza autore non basta', () => {
    expect(judge('SETA', [c('Seta', 'Alessandro Baricco')]).status).toBe('chk')
    expect(judge('SETA ALESSANDRO BARICCO', [c('Seta', 'Alessandro Baricco')]).status).toBe('ok')
  })

  it('lettura parziale: propone ma non decide', () => {
    const v = judge("L'ISOLA DEL", [c("L'isola del tesoro", 'Robert Louis Stevenson'), c("L'isola del giorno prima", 'Umberto Eco')])
    expect(v.status).toBe('chk')
    expect(v.proposals.map((p) => p.title)).toEqual(["L'isola del tesoro", "L'isola del giorno prima"])
  })

  it('niente di leggibile: non letto', () => {
    expect(judge('| 3 ] 1', []).status).toBe('non')
  })

  it('il catalogo non trova niente: da verificare, senza proposte', () => {
    expect(judge('QUADERNO DI RICETTE NONNA', [])).toEqual({ status: 'chk', proposals: [] })
  })
})

import { cleanRead } from './analyze'
describe('pulizia della lettura', () => {
  it('toglie i segni ai bordi', () => {
    expect(cleanRead('| MOMO MI HALL NOE')).toBe('MOMO MI HALL NOE')
    expect(cleanRead("L'ISOLA DEL |")).toBe("L'ISOLA DEL")
    expect(cleanRead('IL BARONE RAMPANTE\\LO CALVINO')).toBe('IL BARONE RAMPANTE LO CALVINO')
  })
})

describe('mai un libro sbagliato', () => {
  it('solo il nome dell’autore sul dorso non diventa un libro con quel titolo', () => {
    const v = judge('ITALO SVEVO', [{ key: 'x', title: 'Italo Svevo.', author: 'Bruno Maier', authors: ['Bruno Maier'], altTitles: [] }])
    expect(v.status).toBe('chk')
  })
})

import { guessFields, isNoise } from './match'
describe('scritte che non sono titoli', () => {
  it('scarta editori e collane, non i titoli', () => {
    expect(isNoise('PICKWICK')).toBe(true)
    expect(isNoise('GRANDI BESTSELLERS')).toBe(true)
    expect(isNoise('THE DOME')).toBe(false)
    expect(isNoise('Seta')).toBe(false)
  })
  it('prepara titolo e autore da correggere a mano', () => {
    expect(guessFields(['STEPHEN', 'KING', 'THE DOME'], [])).toEqual({ author: 'Stephen King', title: 'The dome' })
    expect(guessFields(['NON PERDIAMOCI DI VISTA', 'Federica Bosco'], [c('Altro', 'Federica Bosco')])).toEqual({ author: 'Federica Bosco', title: 'Non perdiamoci di vista' })
    expect(guessFields(['MARCO PRESTA ACCENDIMI'], []).author).toBe('')
  })
})
