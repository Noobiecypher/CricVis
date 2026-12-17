import type { Ground } from './types.js';

/**
 * Campus cricket grounds in Delhi. Coordinates are approximate centres of each
 * ground; edit this list to add your own. A spread of locations is deliberate:
 * some sit next to a CPCB/DPCC monitor, others (DTU, IP University) are far
 * from one, which is exactly the "hard part" of the challenge.
 */
export const GROUNDS: Ground[] = [
  { id: 'du-north', name: 'DU North Campus Ground', campus: 'University of Delhi (North)', lat: 28.6889, lon: 77.2102 },
  { id: 'iit-delhi', name: 'IIT Delhi Cricket Ground', campus: 'IIT Delhi, Hauz Khas', lat: 28.5463, lon: 77.1907 },
  { id: 'jnu', name: 'JNU Sports Ground', campus: 'Jawaharlal Nehru University', lat: 28.5402, lon: 77.1664 },
  { id: 'jamia', name: 'Jamia Bhopal Ground', campus: 'Jamia Millia Islamia', lat: 28.5622, lon: 77.2810 },
  { id: 'dtu', name: 'DTU Sports Ground', campus: 'Delhi Technological University, Rohini', lat: 28.7501, lon: 77.1161 },
  { id: 'ipu-dwarka', name: 'IP University Ground', campus: 'GGSIPU, Dwarka Sector 16C', lat: 28.5942, lon: 77.0193 },
];

/** Bounding box used to pull stations: minLon, minLat, maxLon, maxLat. */
export const DELHI_BBOX: [number, number, number, number] = [76.84, 28.4, 77.35, 28.88];

/** Practice hours in local (IST) time, start inclusive, end exclusive. */
export const PRACTICE_HOURS = { start: 6, end: 18 };
export const PRACTICE_WINDOW_HOURS = 2;
export const TIME_ZONE = 'Asia/Kolkata';
