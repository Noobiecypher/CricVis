# Credits

## Data

- Live PM2.5 readings: [OpenAQ](https://openaq.org), from CPCB, DPCC, IMD and US Embassy monitors.
- Air-quality and weather forecasts: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0); the air-quality forecast comes from
  the Copernicus Atmosphere Monitoring Service (CAMS).
- Air-quality bands: India's National Air Quality Index for PM2.5 (CPCB).
- Map, metro stations and 16 of the grounds: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).
- Aerial photos of grounds: Esri World Imagery, © Esri, Maxar, Earthstar Geographics.

## Design

- Fonts, from Google Fonts (SIL Open Font License): Big Shoulders Display and Onest; Khand and Mukta for Hindi.
- The logo and the cricket-ground-in-smog scene (`src/site/HazeScene.tsx`) are original SVGs made for this site. No stock
  photos are used.

## Software

- Website: React, Lenis and Supabase Auth (`@supabase/auth-js`) (MIT), Leaflet (BSD 2-Clause), react-leaflet (Hippocratic
  License 2.1).
- AWS: AWS SAM CLI, AWS SDK for JavaScript, AWS CDK, Amplify Gen 2, `constructs` and `aws-jwt-verify` (Apache 2.0), and
  Amazon DynamoDB Local.
- Build and tests: Vite, Vitest, esbuild and tsx (MIT), TypeScript (Apache 2.0).

## AI tools

- **Claude Code** (Anthropic) was the AI coding assistant used throughout the build: it helped write and refactor
  the TypeScript in `shared/`, `src/`, `supabase/` and `amplify/`, write the unit tests in `tests/`, fix
  browser-specific layout issues, set up the local AWS version, translate the site into Hindi, and draft documentation.
- **ECC (Everything Claude Code)**, a collection of agents, skills, commands and hooks for Claude Code, was used
  alongside it by the team member who wrote most of the code.
