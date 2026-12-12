import Dexie, { type EntityTable } from 'dexie'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import type { Intervention } from '../depannage/types.ts'

/** Notes d'essai de la phase 0. Plus affichées, mais on ne supprime pas les données existantes. */
export interface Note {
  id: string
  proprietaire: string
  texte: string
  creeLe: string
  enAttente: 0 | 1
}

export type Droit = 'lecture' | 'ecriture'

export interface Projet {
  id: string
  /** Le membre à qui appartient le projet (pas forcément celui qui l'utilise : voir `compte`). */
  proprietaire: string
  /** Le compte qui garde cette copie sur l'appareil : plusieurs personnes peuvent se servir du même appareil. */
  compte: string
  /** Droit sur un projet partagé avec soi. Absent : c'est son propre projet. */
  droit?: Droit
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
  niveau?: 'decouverte' | 'pro'
  /** Mot de passe provisoire donné par l'administrateur : à changer avant de continuer. */
  doitChangerMdp?: boolean
}

export class BaseLocale extends Dexie {
  notes!: EntityTable<Note, 'id'>
  moi!: EntityTable<Moi, 'cle'>
  projets!: EntityTable<Projet, 'id'>
  /** Interventions de dépannage : gardées sur l'appareil seulement. */
  interventions!: EntityTable<Intervention, 'id'>

  constructor(nom = 'schemalab') {
    super(nom)
    this.version(1).stores({ notes: 'id, proprietaire, [proprietaire+enAttente]', moi: 'cle' })
    this.version(2).stores({ projets: 'id, proprietaire, [proprietaire+enAttente]' })
    this.version(3)
      .stores({ projets: 'id, proprietaire, compte, [compte+enAttente]' })
      .upgrade((tx) =>
        tx
          .table('projets')
          .toCollection()
          .modify((p: { proprietaire: string; compte?: string }) => {
            p.compte = p.proprietaire
          }),
      )
    this.version(4).stores({ interventions: 'id, compte, projetId, [compte+projetId]' })
  }
}

export const base = new BaseLocale()
