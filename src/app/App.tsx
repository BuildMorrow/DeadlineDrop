import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { extractCandidates, hasRelativeDates, type Candidate } from '../features/extraction/extract'
import { createCalendar, isValidChecklist, isValidEvent, isValidOptionalText, isValidTitle } from '../features/calendar/ics'
import { localOptions, resolveLocal, type Choice } from '../features/calendar/time'
import { resolveManual, resolveOffset, resolveRange, resolveSourceOccurrence } from '../features/calendar/resolution'
import { checklistItems, toggleChecklistItem } from '../features/calendar/checklist'
import { watchUpdate } from '../lib/watchUpdate'
import { useUnsavedWarning } from '../lib/useUnsavedWarning'
import { translate, type Language } from './i18n'
import { ImageToText } from '../features/ocr/ImageToText'
import { PdfToText } from '../features/pdf/PdfToText'
import { Drafts } from '../features/drafts/Drafts'
import type { DraftContent } from '../features/drafts/storage'
import { EventOverview } from '../features/review/EventOverview'
import { ConflictReview } from '../features/review/ConflictReview'
import { newManualEvent } from '../features/review/manualEvent'

const example = 'Submit final report — 2027-05-20 14:30\nNộp bài tập — 25 tháng 5 năm 2027'
function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, string> = { calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01', arrow: 'M5 12h14m-6-6 6 6-6 6', spark: 'm12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z', lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v10H5zM12 14v2', check: 'M5 12l4 4L19 6', download: 'M12 3v12m-4-4 4 4 4-4M4 18v2h16v-2', trash: 'M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3', globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2c3 3 3 17 0 20M12 2c-3 3-3 17 0 20', file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2', alert: 'M12 3 2 20h20L12 3Zm0 6v4m0 3h.01' }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}
const inputClass = 'field-input'
export default function App() {
  const [language, setLanguage] = useState<Language>('en')
  const t = (value: string) => translate(language, value)
  const v = (en: string, vi: string) => language === 'vi' ? vi : en
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine)
  const [updateWaiting, setUpdateWaiting] = useState(false)
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    let disposed = false
    let stop: (() => void) | undefined
    void navigator.serviceWorker.ready.then(registration => {
      if (!disposed) stop = watchUpdate(registration, () => Boolean(navigator.serviceWorker.controller), () => setUpdateWaiting(true))
    }).catch(() => {})
    return () => { disposed = true; stop?.() }
  }, [])
  useEffect(() => {
    const onlineHandler = () => setOnline(true)
    const offlineHandler = () => setOnline(false)
    window.addEventListener('online', onlineHandler)
    window.addEventListener('offline', offlineHandler)
    return () => { window.removeEventListener('online', onlineHandler); window.removeEventListener('offline', offlineHandler) }
  }, [])
  const [text, setText] = useState('')
  const [referenceOpen, setReferenceOpen] = useState(false)
  const [referenceDate, setReferenceDate] = useState('')
  const [referenceZone, setReferenceZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  const [events, setEvents] = useState<Candidate[]>([])
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set())
  useUnsavedWarning(Boolean(text.trim()) || events.length > 0)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')
  const confirmButtons = useRef<Record<string, HTMLButtonElement | null>>({})
  const eventHeadings = useRef<Record<string, HTMLHeadingElement | null>>({})
  const eventTitles = useRef<Record<string, HTMLInputElement | null>>({})
  const focusAfterAdd = useRef<string | null>(null)
  const removeButtons = useRef<Record<string, HTMLButtonElement | null>>({})
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const focusAfterRemoval = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (focusAfterAdd.current !== null) {
      const id = focusAfterAdd.current; focusAfterAdd.current = null; eventTitles.current[id]?.focus()
    }
    if (focusAfterRemoval.current === null) return
    const next = focusAfterRemoval.current
    focusAfterRemoval.current = null
    if (next) removeButtons.current[next]?.focus()
    else reviewHeading.current?.focus()
  }, [events])
  const removeEvent = (id: string, index: number) => {
    focusAfterRemoval.current = events[index + 1]?.id ?? events[index - 1]?.id ?? ''
    setEvents(current => current.filter(item => item.id !== id))
    setExcludedIds(current => { const next = new Set(current); next.delete(id); return next })
  }
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'browser local time'
  const update = (id: string, change: Partial<Candidate>) => setEvents(current => current.map(event => event.id === id ? { ...event, ...change, confirmed: false } : event))
  const resolve = (event: Candidate, resolver: (candidate: Candidate) => Candidate) => {
    const result = resolver(event)
    update(event.id, result)
    if (!result.needsResolution && isValidEvent(result)) {
      requestAnimationFrame(() => confirmButtons.current[event.id]?.focus())
    }
  }
  const confirmed = events.filter(event => event.confirmed)
  const selected = confirmed.filter(event => !excludedIds.has(event.id))
  function download() {
    try {
      const blob = new Blob([createCalendar(selected)], { type: 'text/calendar;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a'); link.href = url; link.download = 'deadlinedrop.ics'; link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setError('')
    } catch { setError('Could not export the calendar. Please check the events and try again.') }
  }
  const findDates = () => {
    if (hasRelativeDates(text) && !referenceDate) { setReferenceOpen(true); setError('Choose a reference date for relative expressions.'); return }
    if (hasRelativeDates(text)) {
      try { new Intl.DateTimeFormat('en', { timeZone: referenceZone }) } catch { setError('Enter a valid IANA reference time zone, for example Asia/Bangkok.'); return }
    }
    if (events.length > 0 && !window.confirm(v('Finding dates again replaces the current event review. Continue?', 'Tìm lại ngày sẽ thay thế các sự kiện đang kiểm tra. Tiếp tục?'))) return
    setError(''); setExcludedIds(new Set()); setEvents(extractCandidates(text, referenceDate, referenceZone)); setSearched(true)
  }
  const addManualEvent = () => {
    const id = `manual-${crypto.randomUUID()}`
    focusAfterAdd.current = id
    setEvents(current => [...current, newManualEvent(id)])
    setSearched(true)
  }
  const changeText = (value: string) => { if (hasRelativeDates(value)) setReferenceOpen(true); setText(value); setExcludedIds(new Set()); setEvents([]); setSearched(false); setError('') }
  const editText = (value: string) => {
    if (events.length > 0 && !window.confirm(v('Editing the message clears the current event review. Continue?', 'Sửa nội dung sẽ xóa các sự kiện đang kiểm tra. Tiếp tục?'))) return
    changeText(value)
  }
  const changeReference = (field: 'date' | 'zone', value: string) => {
    if (value === (field === 'date' ? referenceDate : referenceZone)) return
    if (events.length > 0 && !window.confirm(v('Changing the reference settings clears the current event review. Continue?', 'Thay đổi thiết lập tham chiếu sẽ xóa các sự kiện đang kiểm tra. Tiếp tục?'))) return
    if (field === 'date') setReferenceDate(value); else setReferenceZone(value)
    setExcludedIds(new Set()); setEvents([]); setSearched(false); setError('')
  }
  const replaceText = (value: string) => {
    if (value === text) return
    if ((text.trim() || events.length > 0) && !window.confirm(v('Replace the current message and clear its event review?', 'Thay thế nội dung hiện tại và xóa các sự kiện đang kiểm tra?'))) return
    changeText(value)
  }
  const appendText = (value: string) => {
    if (!value.trim()) return
    if (events.length > 0 && !window.confirm(v('Adding text clears the current event review. Continue?', 'Thêm nội dung sẽ xóa các sự kiện đang kiểm tra. Tiếp tục?'))) return
    changeText(text ? `${text}\n\n${value}` : value)
  }
  const loadDraft = (draft: DraftContent) => {
    if ((text.trim() || events.length > 0) && !window.confirm(v('Load this draft? The current message and event review will be replaced.', 'Mở bản nháp này? Nội dung và các sự kiện đang kiểm tra sẽ được thay thế.'))) return false
    changeText(draft.text)
    setReferenceDate(draft.referenceDate); setReferenceZone(draft.referenceZone)
    if (hasRelativeDates(draft.text) || draft.referenceDate) setReferenceOpen(true)
    return true
  }
  return <div className="app-shell" data-theme={theme} lang={language}>
    <a className="skip-link" href="#source">{t("Skip to text input")}</a>
    <header className="topbar"><div className="topbar-inner"><a className="brand" href="#top" aria-label={v('DeadlineDrop home', 'Trang chủ DeadlineDrop')}><span className="brand-mark"><Icon name="calendar" size={19} /></span><span>Deadline<span className="brand-drop">Drop</span></span></a><div className="topbar-right"><label className="sr-only" htmlFor="ui-language">Language / Ngôn ngữ</label><select id="ui-language" className="language-select" value={language} onChange={e => setLanguage(e.target.value as Language)}><option value="en">English</option><option value="vi">Tiếng Việt</option></select><button type="button" className="theme-toggle" onClick={() => setTheme(current => current === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? v('Switch to light theme', 'Chuyển sang giao diện sáng') : v('Switch to dark theme', 'Chuyển sang giao diện tối')}>{theme === 'dark' ? v('Light', 'Sáng') : v('Dark', 'Tối')}</button><span className="top-privacy"><Icon name="lock" size={14} /> {t("Private by design")}</span><a className="github-link" href="https://github.com/BuildMorrow/DeadlineDrop" target="_blank" rel="noreferrer">GitHub <span aria-hidden="true">↗</span></a></div></div></header>
    <main id="top" className="main-content">{!online && <p className="offline-notice" role="status">{v('The browser reports you are offline. Text processing is local; image recognition and PDF reading may need a connection.', 'Trình duyệt báo không có mạng. Văn bản được xử lý tại chỗ; nhận dạng ảnh và đọc PDF có thể cần kết nối.')}</p>}{updateWaiting && <p className="offline-notice" role="status">{v('An update is ready. Export anything you need, then close all DeadlineDrop tabs and reopen the app to use it. Closing the page clears your work.', 'Đã có bản cập nhật. Hãy xuất dữ liệu cần giữ, đóng tất cả tab DeadlineDrop rồi mở lại ứng dụng. Đóng trang sẽ xóa nội dung đang làm.')}</p>}
      <div className="hero"><div className="eyebrow">{t("A SIMPLE WAY TO STAY ON TRACK")}</div><h1>{t("Turn messages into")}<br /><span>{t("calendar events.")}</span></h1><p>{t("Paste a message, check the details, and add the dates that matter to your calendar.")}</p><div className="hero-meta"><span><Icon name="lock" size={15} />{t(" Your text stays on your device")}</span><span><Icon name="globe" size={15} />{t(" English & Vietnamese")}</span></div></div>
      <div className="workspace-heading"><div><span className="section-kicker">{t("YOUR WORKSPACE")}</span><h2>{t("Make a little room for what matters.")}</h2><p>{t("Start with a message. We’ll help you get the dates ready.")}</p></div><div className="timezone"><Icon name="globe" size={15} /><span>{timezone}</span></div></div>
      <div className="workspace-grid"><section className="panel input-panel" aria-labelledby="input-heading"><div className="panel-heading"><div className="step-number">01</div><div><h3 id="input-heading">{t("Paste your text")}</h3><p>{t("Start with the details you have.")}</p></div><span className="panel-icon"><Icon name="file" size={19} /></span></div><div className="input-body"><label htmlFor="source" className="field-label">{t("YOUR MESSAGE")}</label><textarea id="source" rows={9} className="source-input" value={text} onChange={e => editText(e.target.value)} placeholder={v('Paste a message, announcement, or notes here...\n\nExample: Submit report on May 20, 2027 at 2:30 pm', 'Dán tin nhắn, thông báo hoặc ghi chú...\n\nVí dụ: Nộp bài ngày 25 tháng 5 năm 2027 lúc 14:30')} /><div className="input-caption"><span>{t("One event per line works best.")}</span><button className="text-button" type="button" onClick={() => replaceText(example)}>{t("Try an example ")}<span aria-hidden="true">↗</span></button></div><details className="reference-settings" open={referenceOpen} onToggle={e => setReferenceOpen(e.currentTarget.open)}><summary>{v("Relative date settings", "Cài đặt ngày tương đối")}</summary><label className="field-label reference-date">{t("REFERENCE DATE FOR RELATIVE DATES")}<input type="date" className={inputClass} value={referenceDate} onChange={e => changeReference('date', e.target.value)} aria-describedby="reference-help" /></label><p id="reference-help" className="reference-help">{t("Choose the date the message refers to. Today, tomorrow, and day counts use this date; weekdays require correction. Changing the date or time zone clears your event review.")}</p><label className="field-label reference-date">{t("REFERENCE TIME ZONE")}<input type="text" className={inputClass} value={referenceZone} onChange={e => changeReference('zone', e.target.value)} aria-describedby="zone-help" /></label><p id="zone-help" className="reference-help">{v(`Use an IANA name, such as Asia/Bangkok or America/New_York. Timed results are displayed in your browser time zone (${timezone}).`, `Dùng tên IANA, ví dụ Asia/Bangkok hoặc America/New_York. Giờ kết quả hiển thị theo múi giờ trình duyệt (${timezone}).`)} </p></details>{error && <p role="alert" className="error-message">{t(error)}</p>}<button className="button button-primary find-button" disabled={!text.trim()} onClick={findDates}>{t("Find dates ")}<Icon name="arrow" size={17} /></button><Drafts language={language} content={{ text, referenceDate, referenceZone }} onLoad={loadDraft} /><ImageToText onUseText={replaceText} onAppendText={appendText} language={language} /><PdfToText onUseText={replaceText} onAppendText={appendText} language={language} /><div className="privacy-note"><Icon name="lock" size={15} /><span>{t("Processed locally. Your text never leaves your browser.")}</span></div></div></section>
      <section className="panel review-panel" aria-labelledby="review-heading"><div className="panel-heading"><div className="step-number step-secondary">02</div><div><h3 id="review-heading" ref={reviewHeading} tabIndex={-1}>{t("Review your events")}</h3><p>{t("Make sure everything looks right.")}</p></div>{events.length > 0 && <span className="count-badge">{events.some(event => event.manual) ? v(`${events.length} in review`, `${events.length} đang kiểm tra`) : language === 'vi' ? `Tìm thấy ${events.length}` : `${events.length} found`}</span>}<button type="button" className="button button-outline manual-add" onClick={addManualEvent}>{v("Add event", "Thêm sự kiện")}</button></div>
      <p className="sr-only" role="status" aria-atomic="true">{searched ? events.some(event => event.manual) ? v(`${events.length} ${events.length === 1 ? "event" : "events"} in review. ${confirmed.length} confirmed.`, `${events.length} sự kiện đang kiểm tra. Đã xác nhận ${confirmed.length}.`) : v(`${events.length} ${events.length === 1 ? 'event' : 'events'} found. ${confirmed.length} confirmed.`, `Tìm thấy ${events.length} sự kiện. Đã xác nhận ${confirmed.length}.`) : ''}</p>{!searched ? <div className="empty-state"><div className="empty-simple"><Icon name="calendar" size={25} /></div><h4>{t("Your events will appear here")}</h4><p>{t("Paste a message and choose “Find dates” to get started.")}</p></div> : events.length === 0 ? <div className="empty-state"><div className="empty-simple"><Icon name="calendar" size={28} /></div><h4>{t("No dates found yet.")}</h4><p>{t("Try a full date with a year, like May 20, 2027.")}</p></div> : <div className="review-body"><p className="review-intro">{t("Check the details against your original text. Editing a confirmed event requires confirmation again.")}</p><EventOverview events={events} language={language} onJump={id => eventHeadings.current[id]?.focus()} /><ConflictReview events={events} language={language} onJump={id => eventHeadings.current[id]?.focus()} /><div className="event-list">{events.map((event, index) => <article key={event.id} className="event-card" aria-labelledby={`event-heading-${event.id}`}><div className="event-head"><div className="event-title-line"><span className="event-icon"><Icon name="calendar" size={16} /></span><div><h4 id={`event-heading-${event.id}`} tabIndex={-1} ref={node => { eventHeadings.current[event.id] = node }}>{v('Event', 'Sự kiện')} {index + 1}</h4><span className={event.confirmed ? 'status confirmed' : 'status'}>{event.confirmed ? v('Confirmed', 'Đã xác nhận') : v('Needs review', 'Cần kiểm tra')}</span></div></div><button ref={node => { removeButtons.current[event.id] = node }} className="icon-button" aria-label={v(`Remove event ${index + 1}`, `Xóa sự kiện ${index + 1}`)} onClick={() => removeEvent(event.id, index)}><Icon name="trash" size={17} /></button></div>{event.manual ? <p className="event-detail">{v("Manually added: enter and check every detail.", "Sự kiện thêm thủ công: hãy nhập và kiểm tra mọi thông tin.")}</p> : <details className="source-text"><summary>{t("Original text")}</summary><p>{event.source}</p></details>}{event.warnings.length > 0 && <div id={`event-warnings-${event.id}`} className="warning-box"><Icon name="alert" size={17} /><ul>{event.warnings.map(warning => <li key={warning}>{t(warning)}</li>)}</ul></div>}
        <label className="field-label event-field">{t("EVENT TITLE")}<input ref={node => { eventTitles.current[event.id] = node }} className={inputClass} value={event.title} aria-invalid={!isValidTitle(event.title)} aria-describedby={!isValidTitle(event.title) ? `title-error-${event.id}` : undefined} onChange={e => update(event.id, { title: e.target.value })} /></label>{!isValidTitle(event.title) && <p className="validation" id={`title-error-${event.id}`}>{v('Enter a title without control characters or invalid Unicode.', 'Nhập tên sự kiện không chứa ký tự điều khiển hoặc Unicode không hợp lệ.')}</p>}
        <details className="event-extra"><summary>{v('Location and notes', 'Địa điểm và ghi chú')}</summary><p>{v('Optional details are included in the calendar file. They are not saved in local drafts.', 'Thông tin tùy chọn được thêm vào tệp lịch. Chúng không được lưu trong bản nháp cục bộ.')}</p><label className="field-label">{v('LOCATION', 'ĐỊA ĐIỂM')}<input className={inputClass} maxLength={500} value={event.location ?? ''} aria-invalid={!isValidOptionalText(event.location ?? '', 500)} aria-describedby={`extra-help-${event.id}`} onChange={e => update(event.id, { location: e.target.value })} /></label><label className="field-label">{v('NOTES', 'GHI CHÚ')}<textarea className="source-input" rows={3} maxLength={5000} value={event.description ?? ''} aria-invalid={!isValidOptionalText(event.description ?? '', 5000)} aria-describedby={`extra-help-${event.id}`} onChange={e => update(event.id, { description: e.target.value })} /></label><p id={`extra-help-${event.id}`}>{v('Remove control characters or invalid Unicode. Changes require event confirmation again.', 'Xóa ký tự điều khiển hoặc Unicode không hợp lệ. Thay đổi cần xác nhận lại sự kiện.')}</p></details>
        <label className="field-label event-field">{v('CHECKLIST (OPTIONAL, ONE ITEM PER LINE)', 'DANH SÁCH VIỆC CẦN LÀM (TÙY CHỌN, MỖI DÒNG MỘT VIỆC)')}<textarea className="source-input" rows={3} maxLength={5000} value={event.checklist ?? ''} aria-invalid={!isValidChecklist(event.checklist ?? '')} aria-describedby={`checklist-help-${event.id}`} onChange={e => update(event.id, { checklist: e.target.value })} /></label><p className="event-detail" id={`checklist-help-${event.id}`}>{v('Added as plain text to the calendar description; changes require confirmation again. Not saved after leaving this page. Remove control characters or invalid Unicode.', 'Được thêm dưới dạng văn bản vào phần mô tả lịch; thay đổi cần xác nhận lại. Không được lưu sau khi rời trang. Xóa ký tự điều khiển hoặc Unicode không hợp lệ.')}</p>
        {checklistItems(event.checklist ?? '').length > 0 && <fieldset className="checklist-items"><legend>{v('Checklist progress', 'Tiến độ việc cần làm')}</legend>{checklistItems(event.checklist ?? '').map(item => <label key={item.index}><input type="checkbox" checked={item.done} onChange={e => update(event.id, { checklist: toggleChecklistItem(event.checklist ?? '', item.index, e.target.checked) })} /> <span>{item.text || v('Untitled item', 'Việc chưa có tên')}</span></label>)}</fieldset>}
        <div className="field-grid"><label className="field-label">{event.resolutionKind === 'source-overlap' ? v('SOURCE DATE', 'NGÀY NGUỒN') : v('DATE', 'NGÀY')}<input type="date" className={inputClass} aria-describedby={event.warnings.length ? `event-warnings-${event.id}` : undefined} disabled={event.resolutionKind === 'source-overlap'} value={event.date} onChange={e => update(event.id, { date: e.target.value, choice: '', editedDate: true })} /></label><label className="field-label">{event.resolutionKind === 'source-overlap' ? v('SOURCE TIME', 'GIỜ NGUỒN') : v('TIME', 'GIỜ')}<input type="time" className={inputClass} aria-describedby={event.warnings.length ? `event-warnings-${event.id}` : undefined} value={event.time} disabled={event.allDay || event.resolutionKind === 'source-overlap'} onChange={e => update(event.id, { time: e.target.value, choice: '', editedTime: true })} /></label></div>
        {event.sourceZone && <p className="event-detail">{v(`Source time zone: ${event.sourceZone}. Times below are in ${timezone}.`, `Múi giờ nguồn: ${t(event.sourceZone)}. Giờ bên dưới theo ${timezone}.`)}</p>}
        {event.manual && <label className="all-day"><input type="checkbox" checked={event.rangeRequired} disabled={event.allDay} onChange={e => { if (!e.target.checked && (event.endDate || event.endTime) && !window.confirm(v("Remove the entered end date and time?", "Xóa ngày và giờ kết thúc đã nhập?"))) return; update(event.id, e.target.checked ? { rangeRequired: true } : { rangeRequired: false, endDate: "", endTime: "", endChoice: "" }) }} />{v(" Add end date and time", " Thêm ngày và giờ kết thúc")}</label>}{event.rangeRequired && <div className="field-grid"><label className="field-label">{t("END DATE")}<input type="date" className={inputClass} value={event.endDate} onChange={e => update(event.id, { endDate: e.target.value, endChoice: '', editedEndDate: true })} /></label><label className="field-label">{t("END TIME")}<input type="time" className={inputClass} value={event.endTime} onChange={e => update(event.id, { endTime: e.target.value, endChoice: '', editedEndTime: true })} /></label></div>}
        {event.needsResolution && <div className="resolution" role="group" aria-label={v('Resolve time ambiguity', 'Giải quyết giờ chưa rõ')}><p><strong>{t("Resolve the source time before confirmation.")}</strong></p>{event.resolutionKind === 'source-overlap' && event.sourceOverlap ? <><p>{v(`${event.sourceOverlap.date} ${event.sourceOverlap.time} occurs twice in ${event.sourceOverlap.zone}. Choose the intended occurrence.`, `${event.sourceOverlap.date} ${event.sourceOverlap.time} xuất hiện hai lần tại ${event.sourceOverlap.zone}. Hãy chọn lần phù hợp.`)}</p><div className="resolution-actions">{localOptions(event.sourceOverlap.date, event.sourceOverlap.time, event.sourceOverlap.zone).map((option, occurrence) => <button key={option.offset} className="button button-outline" disabled={event.editedDate || event.editedTime || event.allDay} onClick={() => resolve(event, candidate => resolveSourceOccurrence(candidate, occurrence === 0 ? 'earlier' : 'later'))}>{v(`${occurrence === 0 ? 'First' : 'Second'} occurrence (UTC${option.offset})`, `Lần ${occurrence === 0 ? 'thứ nhất' : 'thứ hai'} (UTC${option.offset})`)}</button>)}</div><p>{t("The fields above show the source time. Choose an occurrence to display the corresponding local time.")}</p></> : event.resolutionKind === 'zone' ? <><p>{t("Edit the local date and time, or choose all-day. For a range, enter both the start and end date and time, then apply your correction.")}</p><button className="button button-outline" disabled={!event.editedDate || (!event.allDay && !event.editedTime) || (event.rangeRequired && (!event.editedEndDate || !event.editedEndTime))} onClick={() => resolve(event, resolveManual)}>{event.allDay ? v('Apply corrected all-day date', 'Áp dụng ngày cả ngày đã sửa') : v('Apply corrected local time', 'Áp dụng giờ địa phương đã sửa')}</button></> : <div className="resolution-actions"><button className="button button-outline" onClick={() => resolve(event, resolveRange)}>{t("Use as a time range")}</button>{event.resolutionKind === 'offset-or-range' && <button className="button button-outline" onClick={() => resolve(event, resolveOffset)}>{v(`Use ${event.ambiguousOffset} as UTC offset`, `Dùng ${event.ambiguousOffset} làm độ lệch UTC`)}</button>}</div>}</div>}
        {!event.allDay && event.resolutionKind !== 'source-overlap' && ([['Start', event.date, event.time, event.choice], ...(event.rangeRequired ? [['End', event.endDate, event.endTime, event.endChoice]] : [])] as const).map(([label, date, time, choice]) => {
          const options = localOptions(date, time)
          return <div key={label} className="event-detail" aria-live="polite">{date && time && options.length === 0 && <p className="validation">{v(`${label}: this local time does not exist. Choose another time.`, `${label === 'Start' ? 'Bắt đầu' : 'Kết thúc'}: giờ địa phương này không tồn tại. Hãy chọn giờ khác.`)}</p>}{options.length === 2 && <label className="field-label">{v(`${label}: this time occurs twice. Choose an offset.`, `${label === 'Start' ? 'Bắt đầu' : 'Kết thúc'}: giờ này xuất hiện hai lần. Hãy chọn độ lệch.`)}<select className={inputClass} value={choice} onChange={e => update(event.id, label === 'Start' ? { choice: e.target.value as Choice } : { endChoice: e.target.value as Choice })}><option value="">{t("Choose an occurrence")}</option><option value="earlier">{v(`First (${options[0].offset})`, `Lần thứ nhất (${options[0].offset})`)}</option><option value="later">{v(`Second (${options[1].offset})`, `Lần thứ hai (${options[1].offset})`)}</option></select></label>}{resolveLocal(date, time, choice as Choice) && <p><Icon name="clock" size={14} /> {v(label, label === 'Start' ? 'Bắt đầu' : 'Kết thúc')}: {date} {time} {timezone} (UTC{resolveLocal(date, time, choice as Choice)!.offset})</p>}</div>
        })}
        <label className="field-label event-field">{v('REMINDER', 'NHẮC TRƯỚC')}<select className={inputClass} value={event.reminderMinutes ?? ''} disabled={event.allDay} aria-describedby={`reminder-help-${event.id}`} onChange={e => update(event.id, { reminderMinutes: e.target.value ? Number(e.target.value) : undefined })}><option value="">{v('No reminder', 'Không nhắc')}</option><option value="5">{v('5 minutes before', 'Trước 5 phút')}</option><option value="15">{v('15 minutes before', 'Trước 15 phút')}</option><option value="30">{v('30 minutes before', 'Trước 30 phút')}</option><option value="60">{v('1 hour before', 'Trước 1 giờ')}</option><option value="1440">{v('24 hours before', 'Trước 24 giờ')}</option></select></label><p className="event-detail" id={`reminder-help-${event.id}`}>{v('Optional. Added to the calendar file for timed events; your calendar app may not support it. Reminders are not scheduled by DeadlineDrop.', 'Tùy chọn. Được thêm vào tệp lịch cho sự kiện có giờ; ứng dụng lịch có thể không hỗ trợ. DeadlineDrop không tự gửi lời nhắc.')}</p>
        {event.manual && event.rangeRequired && <p className="event-detail">{v("Remove the end time before selecting all-day.", "Hãy bỏ thời gian kết thúc trước khi chọn cả ngày.")}</p>}
        {event.reminderMinutes !== undefined && <p className="event-detail">{v('Choose no reminder before selecting all-day.', 'Chọn không nhắc trước khi chọn cả ngày.')}</p>}
        <label className="all-day"><input type="checkbox" disabled={event.resolutionKind === 'source-overlap' || (event.manual && event.rangeRequired) || event.reminderMinutes !== undefined} checked={event.allDay} onChange={e => update(event.id, { allDay: e.target.checked })} />{t(" All-day event")}</label>
        {!isValidEvent(event) && <p className="validation" aria-live="polite">{t("Enter valid dates and times, resolve warnings, and ensure the end is after the start.")}</p>}
        <button ref={node => { confirmButtons.current[event.id] = node }} className="button button-confirm" aria-label={v(`${event.confirmed ? 'Confirmed' : 'Confirm'} event ${index + 1}`, `${event.confirmed ? 'Đã xác nhận' : 'Xác nhận'} sự kiện ${index + 1}`)} disabled={!isValidEvent(event)} aria-disabled={event.confirmed} onClick={() => { if (!event.confirmed) setEvents(current => current.map(item => item.id === event.id ? { ...item, confirmed: true } : item)) }}><Icon name="check" size={16} />{event.confirmed ? v('Confirmed', 'Đã xác nhận') : v('Confirm event', 'Xác nhận sự kiện')}</button>{event.confirmed && <label className="export-choice"><input type="checkbox" aria-label={v(`Include event ${index + 1} in export`, `Xuất sự kiện ${index + 1}`)} checked={!excludedIds.has(event.id)} onChange={e => { const checked = e.target.checked; setExcludedIds(current => { const next = new Set(current); if (checked) next.delete(event.id); else next.add(event.id); return next }) }} />{v('Include in export', 'Đưa vào tệp lịch')}</label>}</article>)}</div></div>}
      <div className="review-footer"><div><strong>{t("Ready for your calendar?")}</strong><span aria-live="polite">{confirmed.length ? v(`${selected.length} selected of ${confirmed.length} confirmed`, `Đã chọn ${selected.length} / ${confirmed.length} sự kiện đã xác nhận`) : v('Confirm an event to export.', 'Xác nhận sự kiện để xuất lịch.')}</span>{confirmed.length > 0 && <div className="export-actions"><button className="text-button" onClick={() => setExcludedIds(current => { const next = new Set(current); confirmed.forEach(event => next.delete(event.id)); return next })}>{v("Select all confirmed", "Chọn tất cả đã xác nhận")}</button><button className="text-button" onClick={() => setExcludedIds(current => { const next = new Set(current); confirmed.forEach(event => next.add(event.id)); return next })}>{v("Clear export selection", "Bỏ chọn xuất lịch")}</button></div>}</div><button className="button button-export" disabled={!selected.length} onClick={download}><Icon name="download" size={16} />{t(" Export .ics")}</button></div></section></div>
      <div className="bottom-note"><span className="bottom-note-icon"><Icon name="alert" size={16} /></span><p><strong>{t("Before you export.")}</strong>{t(" Check each date and time against your original message. Calendar apps may add a duration when no end time is provided; check events after importing.")}</p></div>
    </main><footer className="site-footer"><div><span>{t("Made for the moments that matter.")}</span><span>{t("Built by ")}<a href="https://github.com/BuildMorrow">BuildMorrow</a> <span aria-hidden="true">·</span>{t(" Open source & free")}</span></div></footer>
  </div>
}
