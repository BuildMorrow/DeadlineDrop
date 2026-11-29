// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ICAL from 'ical.js'
import App from '../src/app/App'
import { extractCandidates } from '../src/features/extraction/extract'
import { createCalendar, isValidEvent } from '../src/features/calendar/ics'

afterEach(cleanup)
describe('optional calendar reminders', () => {
  it('exports no alarm unless the user selects one', () => {
    const [event] = extractCandidates('Meeting 2027-05-20 10:00')
    const output = createCalendar([{ ...event, confirmed: true }])
    expect(output).not.toContain('BEGIN:VALARM')
  })
  it.each([5, 15, 30, 60, 1440])('exports a valid display alarm %i minutes before the start', minutes => {
    const [event] = extractCandidates('Meeting 2027-05-20 10:00')
    const title = 'Họp, kế hoạch; \\ test'
    const output = createCalendar([{ ...event, title, reminderMinutes: minutes, confirmed: true }])
    const calendar = new ICAL.Component(ICAL.parse(output)).getFirstSubcomponent('vevent')
    const alarm = calendar.getFirstSubcomponent('valarm')
    expect(alarm.getFirstPropertyValue('action')).toBe('DISPLAY')
    expect(alarm.getFirstPropertyValue('description')).toBe(title)
    expect(alarm.getFirstPropertyValue('trigger')?.toSeconds()).toBe(-minutes * 60)
    expect(output.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75)).toBe(true)
  })
  it('rejects invalid reminder values and all-day reminders rather than silently omitting them', () => {
    const [event] = extractCandidates('Meeting 2027-05-20 10:00')
    for (const reminderMinutes of [0, -5, 7, 1.5, NaN, Infinity]) {
      expect(isValidEvent({ ...event, reminderMinutes })).toBe(false)
      expect(() => createCalendar([{ ...event, reminderMinutes, confirmed: true }])).toThrow()
    }
    expect(isValidEvent({ ...event, allDay: true, reminderMinutes: 15 })).toBe(false)
    expect(() => createCalendar([{ ...event, allDay: true, reminderMinutes: 15, confirmed: true }])).toThrow()
  })
  it('requires reconfirmation after changing a reminder and makes all-day selection explicit', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('YOUR MESSAGE'), { target: { value: 'Meeting 2027-05-20 10:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find dates' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm event 1' }))
    const reminder = screen.getByLabelText('REMINDER') as HTMLSelectElement
    expect(reminder.value).toBe('')
    fireEvent.change(reminder, { target: { value: '15' } })
    expect((screen.getByRole('button', { name: 'Export .ics' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('checkbox', { name: 'All-day event' }) as HTMLInputElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm event 1' }))
    expect((screen.getByRole('button', { name: 'Export .ics' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.change(reminder, { target: { value: '' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'All-day event' }))
    expect(reminder.disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Export .ics' }) as HTMLButtonElement).disabled).toBe(true)
  })
  if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'America/New_York') {
    it('preserves the selected DST instant and an exact 24-hour reminder', () => {
      const [event] = extractCandidates('Meeting 2027-11-07 01:30')
      expect(isValidEvent({ ...event, reminderMinutes: 1440 })).toBe(false)
      const first = createCalendar([{ ...event, choice: 'earlier', reminderMinutes: 1440, confirmed: true }])
      const second = createCalendar([{ ...event, choice: 'later', reminderMinutes: 1440, confirmed: true }])
      expect(first).toContain('DTSTART:20271107T053000Z')
      expect(second).toContain('DTSTART:20271107T063000Z')
      expect(first).toContain('TRIGGER:-PT1440M')
      expect(second).toContain('TRIGGER:-PT1440M')
    })
  }
})
