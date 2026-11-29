import { Temporal } from '@js-temporal/polyfill'
import type { Candidate } from '../extraction/extract'
import { resolveLocal } from './time'
import { checklistItems } from './checklist'

const escapeText = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
function fold(line: string): string {
  const encoder = new TextEncoder()
  const parts: string[] = []
  let part = ''
  for (const char of line) {
    if (encoder.encode(part + char).length > 75) { parts.push(part); part = ' ' }
    part += char
  }
  parts.push(part)
  return parts.join('\r\n')
}
function utc(date: Date) { return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '') }
// Reject invalid iCalendar value characters rather than silently changing a title.
export function isValidTitle(title: string): boolean {
  if (!title.trim()) return false
  for (const character of title) {
    const code = character.codePointAt(0)!
    if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127 || (code >= 0xd800 && code <= 0xdfff)) return false
  }
  return true
}
export function isValidChecklist(value: string): boolean {
  return value.length <= 5000 && isValidTitle(`x${value}`)
}
export function isValidOptionalText(value: string, limit: number): boolean {
  return value.length <= limit && isValidTitle(`x${value}`)
}
export function isValidEvent(event: Candidate): boolean {
  if (!isValidTitle(event.title) || !/^\d{4}-\d{2}-\d{2}$/.test(event.date)) return false
  if (!isValidChecklist(event.checklist ?? '')) return false
  if (!isValidOptionalText(event.location ?? '', 500) || !isValidOptionalText(event.description ?? '', 5000)) return false
  if (event.reminderMinutes !== undefined && (event.allDay || ![5, 15, 30, 60, 1440].includes(event.reminderMinutes))) return false
  let date: Temporal.PlainDate
  try { date = Temporal.PlainDate.from(event.date) } catch { return false }
  if (date.year < 1000) return false
  if (event.needsResolution) return false
  if (event.allDay) return !event.rangeRequired && !event.endTime && !event.endDate && date.add({ days: 1 }).year <= 9999
  const start = resolveLocal(event.date, event.time, event.choice)
  if (!start || new Date(start.epochMilliseconds).getUTCFullYear() > 9999) return false
  if (event.rangeRequired || event.endTime || event.endDate) {
    const end = resolveLocal(event.endDate, event.endTime, event.endChoice)
    return !!end && new Date(end.epochMilliseconds).getUTCFullYear() <= 9999 && end.epochNanoseconds > start.epochNanoseconds
  }
  return true
}
export function createCalendar(events: Candidate[], now = new Date()): string {
  if (!Number.isFinite(now.getTime()) || now.getUTCFullYear() < 0 || now.getUTCFullYear() > 9999) throw new Error('Invalid calendar timestamp.')
  if (!events.length || events.some(event => !event.confirmed || !isValidEvent(event))) throw new Error('Only valid, confirmed events can be exported.')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BuildMorrow//DeadlineDrop//EN', 'CALSCALE:GREGORIAN']
  events.forEach((event, index) => {
    lines.push('BEGIN:VEVENT', `UID:${crypto.randomUUID()}-${index}@deadlinedrop`, `DTSTAMP:${utc(now)}`, `SUMMARY:${escapeText(event.title.trim())}`)
    if (event.location?.trim()) lines.push(`LOCATION:${escapeText(event.location.trim())}`)
    const checklist = event.checklist?.trim() ? checklistItems(event.checklist).map(item => `- [${item.done ? 'x' : ' '}] ${item.text}`).join('\n') : ''
    const description = [event.description?.trim() ? event.description : '', checklist].filter(Boolean).join('\n\n')
    if (description) lines.push(`DESCRIPTION:${escapeText(description)}`)
    if (event.allDay) {
      const next = Temporal.PlainDate.from(event.date).add({ days: 1 }).toString().replace(/-/g, '')
      lines.push(`DTSTART;VALUE=DATE:${event.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${next}`)
    } else {
      const start = resolveLocal(event.date, event.time, event.choice)!
      lines.push(`DTSTART:${utc(new Date(start.epochMilliseconds))}`)
      if (event.endTime) {
        const end = resolveLocal(event.endDate, event.endTime, event.endChoice)!
        lines.push(`DTEND:${utc(new Date(end.epochMilliseconds))}`)
      }
    }
    if (event.reminderMinutes !== undefined) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(event.title.trim())}`, `TRIGGER:-PT${event.reminderMinutes}M`, 'END:VALARM')
    }
    lines.push('END:VEVENT')
  })
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
