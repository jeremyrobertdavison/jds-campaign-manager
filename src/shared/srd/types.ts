// SPDX-License-Identifier: AGPL-3.0-only
export const srdKinds = ['creature','spell','magic-item','weapon','armor','gear','equipment-reference','feat','class','species','background','condition','rule'] as const
export type SrdKind = typeof srdKinds[number]
export interface SrdRecord {
  readonly id: string
  readonly kind: SrdKind
  readonly name: string
  readonly text: string
  readonly pageStart: number
  readonly pageEnd: number
  readonly fields: Readonly<Record<string,string>>
  readonly layout: readonly SrdLayoutBlock[]
}
export interface SrdMetadata {
  readonly version: string
  readonly license: string
  readonly attribution: string
  readonly sourceSha256: string
  readonly pageCount: number
  readonly counts: Readonly<Record<SrdKind,number>>
}

/** Semantic presentation blocks derived from the PDF's text and row geometry. */
export type SrdLayoutBlock =
  | { readonly type: 'paragraph' | 'heading' | 'fact'; readonly text: string; readonly lead?: string }
  | { readonly type: 'table'; readonly caption?: string; readonly headerRows: number; readonly irregular?: boolean; readonly rows: readonly (readonly string[])[] }
