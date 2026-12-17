import type { Ground } from './types.js';

/**
 * Campus cricket grounds in Delhi. Coordinates are approximate centres of each
 * ground; edit this list to add your own. A spread of locations is deliberate:
 * some sit next to a CPCB/DPCC monitor, others (NIT Narela on the city's edge)
 * are far from one, which is exactly the "hard part" of the challenge.
 */
export const GROUNDS: Ground[] = [
  // University and college grounds
  { id: 'du-north', name: 'DU North Campus Ground', campus: 'University of Delhi (North)', lat: 28.6889, lon: 77.2102 },
  { id: 'du-south', name: 'DU South Campus Ground', campus: 'University of Delhi (South), Dhaula Kuan', lat: 28.5870, lon: 77.1680 },
  { id: 'iit-delhi', name: 'IIT Delhi Cricket Ground', campus: 'IIT Delhi, Hauz Khas', lat: 28.5463, lon: 77.1907 },
  { id: 'jnu', name: 'JNU Sports Ground', campus: 'Jawaharlal Nehru University', lat: 28.5402, lon: 77.1664 },
  { id: 'jamia', name: 'Jamia Bhopal Ground', campus: 'Jamia Millia Islamia', lat: 28.5622, lon: 77.2810 },
  { id: 'jamia-hamdard', name: 'Jamia Hamdard Ground', campus: 'Jamia Hamdard, Tughlakabad', lat: 28.5160, lon: 77.2490 },
  { id: 'iiit-delhi', name: 'IIIT Delhi Ground', campus: 'IIIT Delhi, Okhla Phase III', lat: 28.5459, lon: 77.2732 },
  { id: 'dtu', name: 'DTU Sports Ground', campus: 'Delhi Technological University, Rohini', lat: 28.7501, lon: 77.1161 },
  { id: 'mait', name: 'MAIT Ground', campus: 'Maharaja Agrasen Institute of Technology, Rohini', lat: 28.7196, lon: 77.0661 },
  { id: 'nsut', name: 'NSUT Ground', campus: 'Netaji Subhas University of Technology, Dwarka', lat: 28.6090, lon: 77.0380 },
  { id: 'ipu-dwarka', name: 'IP University Ground', campus: 'GGSIPU, Dwarka Sector 16C', lat: 28.5942, lon: 77.0193 },
  { id: 'nit-delhi', name: 'NIT Delhi Ground', campus: 'NIT Delhi, Narela', lat: 28.8180, lon: 77.1000 },
  { id: 'amity-noida', name: 'Amity Noida Ground', campus: 'Amity University, Noida Sector 125', lat: 28.5440, lon: 77.3330 },
  // Club and public grounds often booked by college teams
  { id: 'arun-jaitley', name: 'Arun Jaitley Stadium', campus: 'Feroz Shah Kotla (DDCA)', lat: 28.6379, lon: 77.2432 },
  { id: 'karnail-singh', name: 'Karnail Singh Stadium', campus: 'Railways ground, Paharganj', lat: 28.6430, lon: 77.2050 },
  { id: 'roshanara', name: 'Roshanara Club Ground', campus: 'Roshanara Club, near North Campus', lat: 28.6790, lon: 77.2005 },
];

/** Bounding box used to pull stations: minLon, minLat, maxLon, maxLat. */
export const DELHI_BBOX: [number, number, number, number] = [76.84, 28.4, 77.35, 28.88];

/** Practice hours in local (IST) time, start inclusive, end exclusive. */
export const PRACTICE_HOURS = { start: 6, end: 18 };
export const PRACTICE_WINDOW_HOURS = 2;
export const TIME_ZONE = 'Asia/Kolkata';
