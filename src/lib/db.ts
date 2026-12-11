import Dexie, { type EntityTable } from 'dexie'

export interface Note {
  id: string
  proprietaire: string
  texte: string
  creeLe: string
  /** 1 = pas encore envoyée au serveur */
  enAttente: 0 | 1
}

/** Identité mémorisée pour ouvrir l'appli sans réseau. */
export interface Moi {
  cle: 'moi'
  id: string
  email: string
  role: 'admin' | 'membre'
}

export class BaseLocale extends Dexie {
  notes!: EntityTable<Note, 'id'>
  moi!: EntityTable<Moi, 'cle'>

  constructor(nom = 'schemalab') {
    super(nom)
    this.version(1).stores({ notes: 'id, proprietaire, [proprietaire+enAttente]', moi: 'cle' })
  }
}

export const base = new BaseLocale()
