# Roadmap

The v0.1 text workflow and v0.2 image workflow are implemented with limited deterministic parsing. Public release verification remains outstanding; later milestones are planned.

## v0.1 — Text to calendar

- Local English and Vietnamese text extraction with explicit uncertainty.
- Review, edit, remove and select candidates before export.
- All-day and timed events and ICS export.

## v0.2 — Image to calendar (implementation complete)

- Local English and Vietnamese OCR for PNG, JPEG and WebP, with editable recognized text feeding the existing review and export workflow.
- The owner has deferred broader accuracy, browser, privacy-network, accessibility and OCR-core licensing verification; these remain unresolved release risks, not completed checks.

## v0.3 — Smart extraction (implementation complete)

- Today/tomorrow, hôm nay/ngày mai and day counts use a user-selected reference date and IANA timezone; unambiguous times are converted to the browser timezone.
- Independently dated sentences can be separated; ambiguous weekdays and linked dates require correction.
- Unsupported time-range formats require both endpoints to be entered; ambiguous dates can be corrected as all-day events.
- The parser remains limited: broader language understanding and representative real-world evaluation remain future improvements. Implementation completion does not mean public release verification is complete.

## v0.4 — UX and accessibility (implementation complete; release verification deferred)

- Keep keyboard focus in the event review after an event is removed.
- Label event groups, associate date/time warnings with their fields, and announce review counts.
- English/Vietnamese interface and dark/light themes are available for the current page session.
- Browser viewport and automated checks have been run; physical-device, screen-reader and comprehensive WCAG verification remain outstanding. Automated checks do not establish WCAG conformance.

## v0.5 — Calendar integration (implementation complete; broader interoperability testing deferred)

- Export confirmed events together in a local ICS file; validate titles and date/time information.
- Automated interoperability and batch-download tests, plus calendar import guidance.
- A browser-downloaded sample was imported and read back in Google Calendar; Outlook and Apple Calendar imports remain unverified.

## v0.6 — PWA and offline (in progress)

- A web app manifest and production service worker for the local text-workflow shell; installation has not yet been verified across browsers.
- Only known application assets are cached; user content and OCR resources are excluded.
- Verification of installation, updates, real offline use across browsers and devices remains outstanding.

## v1.0 — Document to calendar (in progress)

- Experimental local extraction of selectable text from PDFs, with page, file and text limits, a page-by-page view and optional selection of pages to review; review is required. Experimental OCR can process up to five selected pages sequentially with per-page review; a synthetic two-page English/Vietnamese PDF is tested in Node, while browser and real scanned-document validation remains outstanding.
- Manual event checklists can be marked complete before export and included as plain text in event descriptions; calendar task interaction is not supported.
- Broader scanned-document handling and improved language understanding remain planned.
- Optional AI-assisted extraction with an explicit privacy design.

## Later workflow improvements (in progress)

- Optional, user-initiated local drafts save message text and reference settings; event edits and confirmations must be recreated. Stored drafts are unencrypted, limited and deletable; cross-browser and device verification remains outstanding.
- Optional unencrypted JSON backups can be exported and previewed before import. Imports do not overwrite existing drafts and reject conflicts or storage limits.
- A collapsible overview groups candidates by resolved local date, supports title search and review-status filtering, and links to each review card. Filtering does not affect export.
- A month calendar in the overview shows filtered candidates on resolved local dates, supports keyboard navigation and links back to event review; it does not create or confirm events.
- A local review check highlights possible duplicates and overlaps between explicit timed ranges, with unresolved and unchecked events disclosed. It does not automatically merge or block events.
- Users can add an initially empty event manually, with optional explicit timed ranges and the same validation and confirmation requirements as extracted events.
- Timed events can include a user-selected reminder in the exported ICS; reminders are off by default and depend on calendar-app support. All-day reminders are not supported.
- User-entered location and notes can be added during review and included in the exported calendar; they are not inferred from source content or retained in local drafts.

