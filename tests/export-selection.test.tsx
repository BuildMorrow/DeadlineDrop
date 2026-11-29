// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ICAL from 'ical.js'
import App from '../src/app/App'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

function prepare() {
  render(<App />)
  fireEvent.change(screen.getByLabelText('YOUR MESSAGE'), { target: { value: 'One 2027-05-20 10:00\nTwo 2027-05-21 11:00\nUncertain 03/04/2027' } })
  fireEvent.click(screen.getByRole('button', { name: 'Find dates' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm event 1' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm event 2' }))
}

describe('export selection', () => {
  it('exports only selected confirmed events as a valid calendar', async () => {
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
    const create = vi.fn((blob: Blob) => { void blob; return 'blob:test' })
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      prepare()
      fireEvent.click(screen.getByRole('checkbox', { name: 'Include event 1 in export' }))
      expect(screen.getByText('1 selected of 2 confirmed')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Export .ics' }))
      expect(create).toHaveBeenCalledOnce()
      const blob = create.mock.calls[0][0]
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsText(blob)
      })
      const calendar = new ICAL.Component(ICAL.parse(data))
      expect(calendar.getAllSubcomponents('vevent').map(event => event.getFirstPropertyValue('summary'))).toEqual(['Two 2027-05-21 11:00'])
    } finally {
      if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate)
      else Reflect.deleteProperty(URL, 'createObjectURL')
      if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke)
      else Reflect.deleteProperty(URL, 'revokeObjectURL')
    }
  })
  it('clears and restores only confirmed selections, and blocks empty exports', () => {
    prepare()
    fireEvent.click(screen.getByRole('button', { name: 'Clear export selection' }))
    expect((screen.getByRole('button', { name: 'Export .ics' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByRole('checkbox', { name: 'Include event 3 in export' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Select all confirmed' }))
    expect((screen.getByRole('checkbox', { name: 'Include event 1 in export' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: 'Include event 2 in export' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('button', { name: 'Confirm event 3' }) as HTMLButtonElement).disabled).toBe(true)
  })
  it('requires renewed confirmation after editing and keeps an exclusion', () => {
    prepare()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include event 1 in export' }))
    fireEvent.change(screen.getAllByLabelText('EVENT TITLE')[0], { target: { value: 'Edited' } })
    expect(screen.queryByRole('checkbox', { name: 'Include event 1 in export' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm event 1' }))
    expect((screen.getByRole('checkbox', { name: 'Include event 1 in export' }) as HTMLInputElement).checked).toBe(false)
    expect(screen.getByText('1 selected of 2 confirmed')).toBeTruthy()
  })
  it('clears old selections when a new message replaces the review', () => {
    prepare()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include event 1 in export' }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fireEvent.change(screen.getByLabelText('YOUR MESSAGE'), { target: { value: 'New 2027-06-01 10:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find dates' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm event 1' }))
    expect((screen.getByRole('checkbox', { name: 'Include event 1 in export' }) as HTMLInputElement).checked).toBe(true)
  })
})
