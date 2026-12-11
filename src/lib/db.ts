import Dexie, { type EntityTable } from 'dexie'
import type { SchemaDoc } from '../model/schemaDoc.ts'

/** Notes d'essai de la phase 0. Plus affichées, mais on ne supprime pas les données existantes. */
export interface Note {
  id: string
  proprietaire: string
  texte: string
  creeLe: string
  enAttente: 0 | 1
}

export interface Projet {
  id: string
  proprietaire: string
  nom: string
  machine: string
  doc: SchemaDoc
  modifieLe: string
  /** Numéro de version connu du serveur. 0 = jamais envoyé. */
  revision: number
  /** 1 = modification pas encore envoyée au serveur */
  enAttente: 0 | 1
  supprime: boolean
  /** Copie créée parce que le même projet avait été modifié sur deux appareils. */
  conflitAvec: string | null
  /** Date de la dernière version reçue d'un autre appareil. */
  recuLe?: string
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
  projets!: EntityTable<Projet, 'id'>

  constructor(nom = 'schemalab') {
    super(nom)
    this.version(1).stores({ notes: 'id, proprietaire, [proprietaire+enAttente]', moi: 'cle' })
    this.version(2).stores({ projets: 'id, proprietaire, [proprietaire+enAttente]' })
  }
}

export const base = new BaseLocale()
