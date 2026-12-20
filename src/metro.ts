// Nearest metro stations to each ground, worked out once from OpenStreetMap data
// (© OpenStreetMap contributors, ODbL; Overpass API query of 17 Dec 2026 over Delhi NCR: Delhi Metro, Noida Metro Aqua Line and
// Rapid Metro Gurugram stations). Distances are in a straight line from the ground.
// To refresh: query railway=station + station=subway in the Delhi NCR box and rerun the nearest-two step.

import { t } from './i18n';

export type MetroLine = 'Blue' | 'Yellow' | 'Red' | 'Green' | 'Violet' | 'Airport Express' | 'Grey' | 'Rapid Metro' | 'Pink' | 'Magenta' | 'Aqua';
export interface MetroStop { name: string; lines: MetroLine[]; km: number; lat: number; lon: number }

export const LINE_COLOUR: Record<MetroLine, string> = {
  Blue: '#2563c9', Yellow: '#e5b800', Red: '#d33a3a', Green: '#2f8f3a', Violet: '#6a3fa0', 'Airport Express': '#f08a00',
  Grey: '#808792', 'Rapid Metro': '#5a6b7a', Pink: '#e8789a', Magenta: '#b8327c', Aqua: '#1fb0c4',
};

/** Where the cricket field itself is, from OpenStreetMap, where it differs from the campus point used for air estimates. */
export const FIELD: Record<string, [number, number]> = {
  'du-north': [28.68856, 77.20473],
  'du-south': [28.58997, 77.16639],
  'iit-delhi': [28.54425, 77.18898],
  'jamia': [28.56252, 77.27909],
  'jamia-hamdard': [28.51433, 77.24909],
  'iiit-delhi': [28.54841, 77.27391],
  'mait': [28.71919, 77.06676],
  'nsut': [28.61026, 77.04134],
  'amity-noida': [28.54234, 77.33103],
  'arun-jaitley': [28.63769, 77.24303],
  'karnail-singh': [28.63814, 77.21632],
  'roshanara': [28.67479, 77.19552],
  'tau-devi-lal': [28.44301, 77.03583],
  'hare-krishna': [28.5789, 77.4239],
  'noida-stadium': [28.59003, 77.33909],
  'noida-sec79': [28.55906, 77.39627],
  'surajkund': [28.49417, 77.29648],
  'tyca': [28.66716, 77.29068],
  'chhotu-ram': [28.90748, 77.12261],
  'harbaksh': [28.5918, 77.1339],
  'nahar-singh': [28.38706, 77.29574],
  'vasant-kunj': [28.52706, 77.15936],
  'khera-kalan': [28.76845, 77.12562],
  'jns-ghaziabad': [28.65933, 77.43956],
  'ar7': [28.50742, 77.11529],
  'rajokari': [28.50517, 77.10806],
  'talkatora': [28.62315, 77.19615],
  'barwala': [28.76973, 77.0616],
};

/** The two closest metro stations to each ground's field, nearest first. */
export const NEAREST_METRO: Record<string, MetroStop[]> = {
  'du-north': [{ name: "GTB Nagar", lines: ['Yellow'], km: 1.08, lat: 28.69813, lon: 77.2064 }, { name: "Vishwa Vidyalaya", lines: ['Yellow'], km: 1.22, lat: 28.69508, lon: 77.21475 }],
  'du-south': [{ name: "Durgabai Deshmukh South Campus", lines: ['Pink'], km: 0.31, lat: 28.58928, lon: 77.16944 }, { name: "Dhaula Kuan", lines: ['Airport Express'], km: 0.5, lat: 28.59187, lon: 77.16172 }],
  'iit-delhi': [{ name: "IIT Delhi", lines: ['Magenta'], km: 0.62, lat: 28.54701, lon: 77.19455 }, { name: "R. K. Puram", lines: ['Magenta'], km: 0.76, lat: 28.55038, lon: 77.18552 }],
  'jnu': [{ name: "Vasant Vihar", lines: ['Magenta'], km: 2.03, lat: 28.55783, lon: 77.16112 }, { name: "Munirka", lines: ['Magenta'], km: 2.04, lat: 28.5569, lon: 77.17506 }],
  'jamia': [{ name: "Sukhdev Vihar", lines: ['Magenta'], km: 0.51, lat: 28.55975, lon: 77.2749 }, { name: "Jamia Millia Islamia", lines: ['Magenta'], km: 0.71, lat: 28.56305, lon: 77.28634 }],
  'jamia-hamdard': [{ name: "Greater Kailash", lines: ['Magenta'], km: 3.24, lat: 28.54191, lon: 77.23849 }, { name: "Chirag Delhi", lines: ['Magenta'], km: 3.5, lat: 28.54111, lon: 77.23032 }],
  'iiit-delhi': [{ name: "Harkesh Nagar Okhla", lines: ['Violet'], km: 0.62, lat: 28.54293, lon: 77.27504 }, { name: "Govind Puri", lines: ['Violet'], km: 1.03, lat: 28.54455, lon: 77.26428 }],
  'dtu': [{ name: "Samaypur Badli", lines: ['Yellow'], km: 2.25, lat: 28.74464, lon: 77.13827 }, { name: "Rohini Sector 18, 19", lines: ['Yellow'], km: 2.66, lat: 28.73838, lon: 77.13985 }],
  'mait': [{ name: "Rithala", lines: ['Red'], km: 3.95, lat: 28.72081, lon: 77.10718 }, { name: "Nangloi", lines: ['Green'], km: 4.1, lat: 28.6824, lon: 77.06473 }],
  'nsut': [{ name: "Nawada", lines: ['Blue'], km: 1.17, lat: 28.62028, lon: 77.04508 }, { name: "Dwarka Mor", lines: ['Blue'], km: 1.28, lat: 28.61931, lon: 77.03328 }],
  'ipu-dwarka': [{ name: "Dwarka\u2013Kakrola", lines: ['Blue', 'Grey'], km: 2.33, lat: 28.61494, lon: 77.02276 }, { name: "Nangli", lines: ['Grey'], km: 2.71, lat: 28.6173, lon: 77.01044 }],
  'nit-delhi': [{ name: "Samaypur Badli", lines: ['Yellow'], km: 8.97, lat: 28.74464, lon: 77.13827 }, { name: "Rohini Sector 18, 19", lines: ['Yellow'], km: 9.67, lat: 28.73838, lon: 77.13985 }],
  'amity-noida': [{ name: "Okhla Bird Sanctuary", lines: ['Magenta'], km: 1.5, lat: 28.55294, lon: 77.3216 }, { name: "Kalindi Kunj", lines: ['Magenta'], km: 2.04, lat: 28.54292, lon: 77.31011 }],
  'arun-jaitley': [{ name: "Delhi Gate", lines: ['Violet'], km: 0.28, lat: 28.63922, lon: 77.24078 }, { name: "ITO", lines: ['Violet'], km: 1.07, lat: 28.62819, lon: 77.24104 }],
  'karnail-singh': [{ name: "Rajiv Chowk", lines: ['Blue', 'Yellow'], km: 0.67, lat: 28.63271, lon: 77.21931 }, { name: "Ramakrishna Ashram Marg", lines: ['Blue'], km: 0.77, lat: 28.63924, lon: 77.20858 }],
  'roshanara': [{ name: "Pratap Nagar", lines: ['Red'], km: 0.96, lat: 28.66672, lon: 77.1989 }, { name: "Shastri Nagar", lines: ['Red'], km: 1.43, lat: 28.67009, lon: 77.18186 }],
  'talkatora': [{ name: "Shivaji Stadium", lines: ['Airport Express'], km: 1.61, lat: 28.6289, lon: 77.21132 }, { name: "Patel Chowk", lines: ['Yellow'], km: 1.75, lat: 28.62297, lon: 77.21403 }],
  'harbaksh': [{ name: "Delhi Cantt", lines: ['Pink'], km: 1.98, lat: 28.60862, lon: 77.14042 }, { name: "Dhaula Kuan", lines: ['Airport Express'], km: 2.72, lat: 28.59187, lon: 77.16172 }],
  'vasant-kunj': [{ name: "Chhatarpur", lines: ['Yellow'], km: 2.73, lat: 28.50672, lon: 77.175 }, { name: "Qutab Minar", lines: ['Yellow'], km: 3.08, lat: 28.51295, lon: 77.18645 }],
  'rajokari': [{ name: "Moulsari Avenue", lines: ['Rapid Metro'], km: 1.4, lat: 28.50078, lon: 77.09463 }, { name: "Phase 3", lines: ['Rapid Metro'], km: 1.91, lat: 28.49357, lon: 77.09366 }],
  'ar7': [{ name: "Moulsari Avenue", lines: ['Rapid Metro'], km: 2.15, lat: 28.50078, lon: 77.09463 }, { name: "Phase 3", lines: ['Rapid Metro'], km: 2.62, lat: 28.49357, lon: 77.09366 }],
  'tyca': [{ name: "East Azad Nagar", lines: ['Pink'], km: 0.63, lat: 28.66468, lon: 77.28484 }, { name: "Shahdara", lines: ['Red'], km: 0.7, lat: 28.67343, lon: 77.28989 }],
  'barwala': [{ name: "Rithala", lines: ['Red'], km: 7.02, lat: 28.72081, lon: 77.10718 }, { name: "Samaypur Badli", lines: ['Yellow'], km: 7.98, lat: 28.74464, lon: 77.13827 }],
  'khera-kalan': [{ name: "Samaypur Badli", lines: ['Yellow'], km: 2.92, lat: 28.74464, lon: 77.13827 }, { name: "Rohini Sector 18, 19", lines: ['Yellow'], km: 3.62, lat: 28.73838, lon: 77.13985 }],
  'noida-stadium': [{ name: "Noida City Centre", lines: ['Blue'], km: 2.38, lat: 28.57473, lon: 77.35616 }, { name: "Noida Golf Course", lines: ['Blue'], km: 2.62, lat: 28.56738, lon: 77.34632 }],
  'noida-sec79': [{ name: "Rainbow", lines: ['Aqua'], km: 2.45, lat: 28.57436, lon: 77.37823 }, { name: "NSEZ", lines: ['Aqua'], km: 2.97, lat: 28.5324, lon: 77.39475 }],
  'hare-krishna': [{ name: "Rainbow", lines: ['Aqua'], km: 4.49, lat: 28.57436, lon: 77.37823 }, { name: "NSEZ", lines: ['Aqua'], km: 5.9, lat: 28.5324, lon: 77.39475 }],
  'jns-ghaziabad': [{ name: "Shaheed Sthal", lines: ['Red'], km: 2.67, lat: 28.67064, lon: 77.41547 }, { name: "Hindon River", lines: ['Red'], km: 3.58, lat: 28.67343, lon: 77.40654 }],
  'tau-devi-lal': [{ name: "Millennium City Centre Gurugram", lines: ['Yellow'], km: 4.03, lat: 28.45934, lon: 77.07266 }, { name: "IFFCO Chowk", lines: ['Yellow'], km: 4.84, lat: 28.47233, lon: 77.07242 }],
  'nahar-singh': [{ name: "Bata Chowk", lines: ['Violet'], km: 1.74, lat: 28.38584, lon: 77.31346 }, { name: "Neelam Chowk Ajronda", lines: ['Violet'], km: 2.0, lat: 28.39749, lon: 77.31243 }],
  'surajkund': [{ name: "Badarpur", lines: ['Violet'], km: 0.65, lat: 28.49317, lon: 77.30302 }, { name: "Tughlakabad", lines: ['Violet'], km: 0.95, lat: 28.50236, lon: 77.29924 }],
  'chhotu-ram': [{ name: "Samaypur Badli", lines: ['Yellow'], km: 18.17, lat: 28.74464, lon: 77.13827 }, { name: "Rohini Sector 18, 19", lines: ['Yellow'], km: 18.88, lat: 28.73838, lon: 77.13985 }],
};

/** The same in a few words, for the home page's cards. */
export function shortLeg(km: number): string {
  const full = lastLeg(km);
  if (full === t('too far to walk: take an auto, cab or bus from there')) return t('then an auto or cab');
  return full.replace(/, (or|या) .*$/, '');
}

/** Roughly how to get from the metro to the ground: streets add about 30% to the straight line, walking is ~4.5 km/h. */
export function lastLeg(km: number): string {
  const walkMin = Math.max(5, Math.round((km * 1.3 * 60) / 4.5 / 5) * 5);
  if (km <= 2) return t('about {n} min walk', { n: walkMin });
  if (km <= 5) return t('about {n} min walk, or a short auto ride', { n: walkMin });
  return t('too far to walk: take an auto, cab or bus from there');
}

export const lineLabel = (s: MetroStop) => s.lines.map((l) => t(l)).join('/');

/** Google Maps links: no key needed, they open in Maps. */
export const mapsLinks = (name: string, campus: string, lat: number, lon: number) => ({
  directions: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=transit`,
  photos: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${campus}`)}`,
  streetView: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`,
});

/** The point to show and route to: the field where we know it, else the campus. */
export const fieldOf = (g: { id: string; lat: number; lon: number }): [number, number] => FIELD[g.id] ?? [g.lat, g.lon];
