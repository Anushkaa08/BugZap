# BugZap Frontend

React 18 + Vite + Tailwind CSS single-page app for BugZap.

```powershell
npm install
npm run dev            # http://localhost:5173 (proxies /api to http://localhost:8000)
npm test               # Vitest + React Testing Library
npm run test:coverage
npm run lint           # ESLint
npm run format         # Prettier
npm run build          # production build in dist/
npm run preview        # serve the production build on http://localhost:4173
```

The backend must be running (see the root README). Set `VITE_API_URL` only when the API is served from a different origin than the frontend.

Folder guide: `components/` (common, layout, dashboard, issues, projects, charts), `pages/` (one per route), `context/` (auth, theme, toasts, notifications), `services/` (Axios client and endpoints), `hooks/`, `utils/`, `routes/` (route guards), `test/`.
