# Credits

- Live PM2.5 readings: [OpenAQ](https://openaq.org), from CPCB, DPCC and IMD monitors.
- Forecast: [Open-Meteo air-quality API](https://open-meteo.com/en/docs/air-quality-api) (Copernicus CAMS).
- Air-quality bands: India's National Air Quality Index for PM2.5 (CPCB).
- Map tiles: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Fonts: Big Shoulders Display and Onest, from Google Fonts (SIL Open Font License).
- Imagery: the cricket-ground-in-smog scene on the landing page is an original SVG drawn for this site
  (`src/site/HazeScene.tsx`). No stock photos are used.
- Libraries: React, Leaflet and react-leaflet, Lenis, Supabase Auth (`@supabase/auth-js`), AWS CDK and Amplify
  Gen 2, Vite, Vitest and esbuild, each under its own open-source licence (see `package.json`).

## AI tools

- **Claude Code** (Anthropic) was the AI coding assistant used throughout the build: it helped write and refactor
  the TypeScript in `shared/`, `src/`, `supabase/` and `amplify/`, write the unit tests in `tests/`, fix
  browser-specific layout issues, and draft documentation.
- **ECC (Everything Claude Code)**, a collection of agents, skills, commands and hooks for Claude Code, was used
  alongside it by the team member who wrote most of the code.
