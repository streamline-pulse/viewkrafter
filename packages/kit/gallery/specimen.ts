/**
 * One live example per component, in English and in French. The documentation shows them with their
 * own source, and the tests go through them in a browser: what is written there is what runs.
 */
import type { Component } from '@streamline-pulse/viewkrafter-templates'

export type Lang = 'en' | 'fr'
export type Say = <T>(en: T, fr: T) => T
export type Part = new () => Component

export interface Specimen {
  xml: string
  /** The class behind the template, when it does something. */
  code?: Part
}

export type Make = (l: Say) => Specimen

/** The template of an example, without the blanks of the file it is written in. */
export function dedent(xml: string): string {
  const lines = xml.replace(/^\n+|\s+$/g, '').split('\n')
  const least = Math.min(...lines.filter((line) => line.trim()).map((line) => line.length - line.trimStart().length))
  return lines.map((line) => line.slice(least)).join('\n')
}

/** The class of an example as the person reads it: what stands between the two marks, in their language. */
export function codeOf(source: string, lang: Lang): string {
  const found = /\/\/ #region\n([\s\S]*?)\n\s*\/\/ #endregion/.exec(source)
  if (!found) return ''
  const words = /\bl\(\s*('(?:[^'\\]|\\.)*'|`[^`]*`),\s*('(?:[^'\\]|\\.)*'|`[^`]*`),?\s*\)/g
  return dedent(found[1].replace(words, (_, en: string, fr: string) => (lang === 'fr' ? fr : en)))
    .replace(/^code: class extends/, 'class Example extends')
    .replace(/,$/, '')
}

