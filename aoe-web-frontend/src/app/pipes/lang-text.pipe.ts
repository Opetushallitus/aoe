import { Pipe, PipeTransform } from '@angular/core'

export type LangText = { fi?: string; sv?: string; en?: string }

export const langText = (text: LangText, lang: string): string =>
  text?.[lang] || text?.fi || text?.sv || text?.en || ''

export const langTextOfRows = <K extends string>(
  rows: Array<{ language: string } & Record<K, string>>,
  field: K,
  lang: string
): string =>
  langText(Object.fromEntries((rows ?? []).map((row) => [row.language, row[field]])), lang)

@Pipe({ name: 'langText' })
export class LangTextPipe implements PipeTransform {
  transform(text: LangText, lang: string): string {
    return langText(text, lang)
  }
}
