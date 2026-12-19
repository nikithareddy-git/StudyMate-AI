# StudyMate AI

An AI-assisted study management web application designed for university students preparing for examinations. It combines deadline-based planning, syllabus organization, notes, progress tracking, practice, and a document-aware learning assistant.

**Live demo:** [StudyMate AI](https://studymate-study-planner-q0udl.wellmimosa64.chatgpt.site)

## Features

- Exam → subject → unit → topic hierarchy, with circular completion checkboxes and progress indicators.
- Whole-exam syllabus import, AI-assisted syllabus extraction and manual correction, including university syllabus formats such as JNTUH.
- Deadline-based daily study planning, task management, calendar, revision and focus/break timers.
- Chapter PDFs, a rich-text note editor (including diagrams, images and tables), chapter-wise notes and PDF export.
- Gemini-powered assistant with learning mode, subject and document context, and document/image attachments.
- MCQ quizzes with feedback, flashcards, and separate written question papers with configurable marks, duration, difficulty and reference-paper uploads.
- Global search, notifications, and study analytics.
- Browser-local offline data and cached chapter files; AI requests require an internet connection.

## Technology stack

- React, TypeScript, CSS and Vinext (Next.js-compatible framework)
- Vite and Cloudflare Workers
- Cloudflare D1 (SQLite) for synced workspace data and R2 for uploaded files
- Browser localStorage, IndexedDB and a service worker for offline access
- Google Gemini API for AI features
- ChatGPT Sites-managed sign-in on the hosted deployment

## Source structure

| Path | Responsibility |
|---|---|
| `app/workspace.tsx` | Main study interface and interactions |
| `app/planner.ts` | Deadline-based schedule generation |
| `app/exam-syllabus.ts`, `app/syllabus-assistant.ts` | Syllabus analysis and validation |
| `app/study-experience.ts` | Topic scopes, document organization and practice validation |
| `app/offline.ts`, `public/study-offline.js` | Offline storage and application shell cache |
| `app/api/` | Server-side workspace, file and Gemini routes |
| `db/`, `drizzle/` | Database schema and migrations |
| `tests/` | Automated tests |

## Local development

Requirements: Node.js 22.13+ and npm. In the extracted repository root:

```bash
npm ci
npm run dev
```

Open the local URL printed by the development server. The portable development profile supports mock sign-in on loopback only. For the full signed-in live experience, use the demo above. The hosted deployment uses Sites-managed identity and Cloudflare storage bindings. A standalone production deployment would require configuring equivalent trusted authentication, storage and server-side secrets; GitHub Pages alone cannot host the API routes.

Build: `npm run build`. To run the TypeScript tests with a compatible TypeScript runner, use `npx tsx --test tests/*.test.ts` (install/approve the runner if prompted). The published source passed 30 automated tests and production build checks; the exported copy removes the deployment project ID and adds this documentation, and has not been independently rebuilt.

## Configuration and privacy

AI connectivity requires a working Gemini credential. The hosted application accepts user API keys via Settings and stores them encrypted with a server-side `STUDYMATE_ENCRYPTION_KEY`. A server-supplied `GEMINI_API_KEY` can also be configured in the runtime secret store. Do not commit actual credentials, `.env` / `.dev.vars` files, local runtime data, uploaded documents, or database backups. This export includes source code only, not personal student records or runtime secrets.

## Known limitations

- Offline access is device-specific and requires an initial online visit and downloaded/cached files. AI features need a network connection.
- Saved notes are editable in the app; exported PDFs are static.
- Generated question papers are practice materials, not verified official university examinations.
- Android packaging is a possible future enhancement; this repository is the web version.

## Project background

StudyMate AI was designed around student needs and developed with AI-assisted coding. The project is suitable for demonstrating requirements gathering, UI iteration, scheduling logic, document organization, API integration, testing and deployment. Third-party components retain their respective licenses.

## Application Screenshots

### Dashboard
![Dashboard](screenshots/dashboard.jpg)

### Subjects and Syllabus
![Syllabus](screenshots/syllabus.jpg)

### Unit Progress Tracking
![Unit Checklist](screenshots/unit-checklist.jpg)

### Study Planner
![Study Planner](screenshots/planner.jpg)

### Rich Text Notes Editor
![Notes Editor](screenshots/notes.jpg)

### AI Learning Assistant
![AI Assistant](screenshots/ai-assistant.jpg)

### Study Timer
![Study Timer](screenshots/timer.jpg)

### Custom Question Paper Generator
![Question Paper Generator](screenshots/question-papers.jpg)
