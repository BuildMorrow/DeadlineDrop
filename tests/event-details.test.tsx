// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ICAL from 'ical.js'
import App from '../src/app/App'
import { extractCandidates } from '../src/features/extraction/extract'
import { createCalendar, isValidEvent } from '../src/features/calendar/ics'

afterEach(cleanup)
describe('calendar location and notes', () => {
  it('preserves Unicode, escaped punctuation and multiline notes with a checklist', () => {
    const [event] = extractCandidates('Meeting 2027-05-20 10:00')
    const location = 'Phòng 2, tầng 3; A\\B'
    const description = 'Chuẩn bị tài liệu, bản gốc; 📅\nLiên hệ: nhóm A\\B'
    const output = createCalendar([{ ...event, location, description, checklist: '[x] Gửi báo cáo\nXem lịch', confirmed: true }])
    const component = new ICAL.Component(ICAL.parse(output)).getFirstSubcomponent('vevent')
    expect(component.getFirstPropertyValue('location')).toBe(location)
    expect(component.getFirstPropertyValue('description')).toBe(`${description}\n\n- [x] Gửi báo cáo\n- [ ] Xem lịch`)
    expect(component.getAllProperties('description')).toHaveLength(1)
    expect(output.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75)).toBe(true)
  })
  it('does not add optional properties when the user supplies none', () => {
    const [event] = extractCandidates('Meeting 2027-05-20 10:00')
    const component = new ICAL.Component(ICAL.parse(createCalendar([{ ...event, confirmed: true }]))).getFirstSubcomponent('vevent')
    expect(component.getFirstProperty('location')).toBeNull()
    expect(component.getFirstProperty('description')).toBeNull()
  })
  it.each([{ location: 'bad\u0000' }, { description: 'bad\u001b' }, { location: 'x'.repeat(501) }, { description: 'x'.repeat(5001) }, { description: 'bad\ud800' }])('rejects invalid optional details without exporting them', invalid => {
    const [event] = extractCandidates('Meeting 2027-05-20 10:00')
    expect(isValidEvent({ ...event, ...invalid })).toBe(false)
    expect(() => createCalendar([{ ...event, ...invalid, confirmed: true }])).toThrow()
  })
  it('prevents calendar injection from multiline notes', () => {
    const [event] = extractCandidates('Meeting 2027-05-20 10:00')
    const output = createCalendar([{ ...event, description: 'A\r\nEND:VEVENT\r\nBEGIN:VEVENT', confirmed: true }])
    const calendar = new ICAL.Component(ICAL.parse(output))
    expect(calendar.getAllSubcomponents('vevent')).toHaveLength(1)
    expect(calendar.getFirstSubcomponent('vevent').getFirstPropertyValue('description')).toBe('A\nEND:VEVENT\nBEGIN:VEVENT')
  })
  it('requires confirmation again after edits to optional details', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('YOUR MESSAGE'), { target: { value: 'Meeting 2027-05-20 10:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find dates' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm event 1' }))
    fireEvent.click(screen.getByText('Location and notes'))
    fireEvent.change(screen.getByLabelText('LOCATION'), { target: { value: 'Meeting room' } })
    expect((screen.getByRole('button', { name: 'Export .ics' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm event 1' }))
    fireEvent.change(screen.getByLabelText('NOTES'), { target: { value: 'Bring notes' } })
    expect((screen.getByRole('button', { name: 'Export .ics' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('NOTES'), { target: { value: 'bad\u0000' } })
    expect(screen.getByLabelText('NOTES').getAttribute('aria-invalid')).toBe('true')
    expect((screen.getByRole('button', { name: 'Confirm event 1' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
