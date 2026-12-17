import type { Ground } from './types.js';

/**
 * Cricket grounds in Delhi NCR: campuses, clubs and public stadiums. Coordinates are approximate centres of each
 * ground; edit this list to add your own. A spread of locations is deliberate:
 * some sit next to a CPCB/DPCC monitor, others (NIT Narela on the city's edge)
 * are far from one, which is exactly the "hard part" of the challenge.
 */
export const GROUNDS: Ground[] = [
  // University and college grounds
  { id: 'du-north', name: 'DU North Campus Ground', campus: 'University of Delhi (North)', lat: 28.6889, lon: 77.2102,
    contact: { label: 'University of Delhi Sports Council (no public number found)', source: 'https://dusc.du.ac.in/' } },
  { id: 'du-south', name: 'DU South Campus Ground', campus: 'University of Delhi (South), Dhaula Kuan', lat: 28.5870, lon: 77.1680,
    contact: { label: 'University of Delhi Sports Council (no public number found)', source: 'https://dusc.du.ac.in/' } },
  { id: 'iit-delhi', name: 'IIT Delhi Cricket Ground', campus: 'IIT Delhi, Hauz Khas', lat: 28.5463, lon: 77.1907,
    contact: { phone: '011-2659-7135', label: 'IIT Delhi main line (ask for the Sports Officer, SAC)', source: 'https://home.iitd.ac.in/for-faculty-around-campus-sports.php' } },
  { id: 'jnu', name: 'JNU Sports Ground', campus: 'Jawaharlal Nehru University', lat: 28.5402, lon: 77.1664,
    contact: { phone: '011-2670-4090', label: 'JNU reception (ask for the sports office)', source: 'https://jnu.ac.in/contactus' } },
  { id: 'jamia', name: 'Jamia Bhopal Ground', campus: 'Jamia Millia Islamia', lat: 28.5622, lon: 77.2810,
    contact: { phone: '011-2698-5705', label: 'Jamia Games & Sports office, ext. 1795 / 1797', source: 'https://jmi.ac.in/ACADEMICS/Games-&-Sports/Contact-Us' } },
  { id: 'jamia-hamdard', name: 'Jamia Hamdard Ground', campus: 'Jamia Hamdard, Tughlakabad', lat: 28.5160, lon: 77.2490,
    contact: { phone: '011-2605-9688', label: 'Jamia Hamdard main line', source: 'https://www.jamiahamdard.ac.in/jamia-hamdard-public-self-disclosure923' } },
  { id: 'iiit-delhi', name: 'IIIT Delhi Ground', campus: 'IIIT Delhi, Okhla Phase III', lat: 28.5459, lon: 77.2732,
    contact: { label: 'IIIT Delhi sports council (no public number found)', source: 'https://iiitd.ac.in/life/sports-recreation' } },
  { id: 'dtu', name: 'DTU Sports Ground', campus: 'Delhi Technological University, Rohini', lat: 28.7501, lon: 77.1161,
    contact: { label: 'DTU website (no official number found)', source: 'https://dtu.ac.in/' } },
  { id: 'mait', name: 'MAIT Ground', campus: 'Maharaja Agrasen Institute of Technology, Rohini', lat: 28.7196, lon: 77.0661,
    contact: { phone: '+91 93119 19563', label: 'MAIT main line (Director’s office)', source: 'https://mait.ac.in/index.php/contact-us' } },
  { id: 'nsut', name: 'NSUT Ground', campus: 'Netaji Subhas University of Technology, Dwarka', lat: 28.6090, lon: 77.0380,
    contact: { phone: '011-2509-9053', label: 'NSUT Student Activity Centre (Gymnasium)', source: 'https://nsut.ac.in/en/department/contact/113' } },
  { id: 'ipu-dwarka', name: 'IP University Ground', campus: 'GGSIPU, Dwarka Sector 16C', lat: 28.5942, lon: 77.0193,
    contact: { label: 'GGSIPU website (no main number found)', source: 'https://www.ipu.ac.in/' } },
  { id: 'nit-delhi', name: 'NIT Delhi Ground', campus: 'NIT Delhi, Narela', lat: 28.8180, lon: 77.1000,
    contact: { phone: '011-3386-1005', label: 'NIT Delhi main line', source: 'https://nitdelhi.ac.in/how-to-reach' } },
  { id: 'amity-noida', name: 'Amity Noida Ground', campus: 'Amity University, Noida Sector 125', lat: 28.5440, lon: 77.3330,
    contact: { label: 'Amity University website (no number checked)', source: 'https://www.amity.edu/' } },
  // Club and public grounds often booked by college teams
  { id: 'arun-jaitley', name: 'Arun Jaitley Stadium', campus: 'Feroz Shah Kotla (DDCA)', lat: 28.6379, lon: 77.2432,
    contact: { label: 'DDCA website (no public number found)', source: 'https://ddca.in/' } },
  { id: 'karnail-singh', name: 'Karnail Singh Stadium', campus: 'Railways ground, Paharganj', lat: 28.6430, lon: 77.2050,
    contact: { label: 'Northern Railway sports (no public number found)', source: 'https://nr.indianrailways.gov.in/' } },
  { id: 'roshanara', name: 'Roshanara Club Ground', campus: 'Roshanara Club, near North Campus', lat: 28.6790, lon: 77.2005,
    contact: { label: 'Roshanara Club is run by DDA (no public number found)', source: 'https://dda.gov.in/' } },
  // More grounds across Delhi NCR, from OpenStreetMap (© OpenStreetMap contributors, ODbL; checked 17 Dec 2026).
  { id: 'talkatora', name: 'Talkatora Cricket Stadium', campus: 'Talkatora Garden, New Delhi', lat: 28.6231, lon: 77.1962,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/way/1279278454' } },
  { id: 'harbaksh', name: 'Harbaksh Stadium', campus: 'Delhi Cantonment', lat: 28.5918, lon: 77.1339,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/node/14051250809' } },
  { id: 'vasant-kunj', name: 'Vasant Kunj Sports Complex', campus: 'Vasant Kunj, south Delhi', lat: 28.5271, lon: 77.1594,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/way/297693821' } },
  { id: 'rajokari', name: 'Rajokari Cricket Field', campus: 'Rajokari, south Delhi', lat: 28.5052, lon: 77.1081,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/way/1257188604' } },
  { id: 'ar7', name: 'AR7 Cricket Ground', campus: 'Near Rajokari, south Delhi', lat: 28.5074, lon: 77.1153,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/way/1257188602' } },
  { id: 'tyca', name: 'TYCA Cricket Academy', campus: 'Shahdara, east Delhi', lat: 28.6672, lon: 77.2907,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/node/12596616605' } },
  { id: 'barwala', name: 'Barwala Cricket Stadium', campus: 'Barwala, outer north Delhi', lat: 28.7697, lon: 77.0616,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/way/1427895889' } },
  { id: 'khera-kalan', name: 'Khera Kalan Cricket Ground', campus: 'Khera Kalan, outer north Delhi', lat: 28.7685, lon: 77.1256,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/way/741157317' } },
  { id: 'noida-stadium', name: 'Noida Cricket Stadium', campus: 'Noida Stadium, Sector 21A, Noida', lat: 28.5900, lon: 77.3391,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/node/11697212877' } },
  { id: 'noida-sec79', name: 'Sector 79 Cricket Field', campus: 'Sector 79, Noida', lat: 28.5591, lon: 77.3963,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/node/11697416732' } },
  { id: 'hare-krishna', name: 'Hare Krishna Ground', campus: 'Greater Noida West', lat: 28.5789, lon: 77.4239,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/node/10542670146' } },
  { id: 'jns-ghaziabad', name: 'Jawaharlal Nehru Stadium, Ghaziabad', campus: 'Ghaziabad', lat: 28.6593, lon: 77.4396,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/way/1208801715' } },
  { id: 'tau-devi-lal', name: 'Tau Devi Lal Cricket Stadium', campus: 'Sector 38, Gurugram', lat: 28.4430, lon: 77.0358,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/node/6094964171' } },
  { id: 'nahar-singh', name: 'Nahar Singh Stadium', campus: 'New Industrial Township, Faridabad', lat: 28.3871, lon: 77.2957,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/way/143683338' } },
  { id: 'surajkund', name: 'Surajkund International Cricket Academy', campus: 'Badarpur–Faridabad border', lat: 28.4942, lon: 77.2965,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/node/12585471060' } },
  { id: 'chhotu-ram', name: 'Sir Chhotu Ram Stadium', campus: 'Nangal Kalan, Sonipat', lat: 28.9075, lon: 77.1226,
    contact: { label: 'Mapped on OpenStreetMap (no public number found)', source: 'https://www.openstreetmap.org/node/13809984166' } },
];

/** Bounding box used to pull stations: minLon, minLat, maxLon, maxLat. Covers Delhi NCR: Gurugram, Faridabad, Noida, Greater Noida, Ghaziabad and Sonipat's edge. */
export const DELHI_BBOX: [number, number, number, number] = [76.84, 28.3, 77.55, 28.96];

/** Practice hours in local (IST) time, start inclusive, end exclusive. */
export const PRACTICE_HOURS = { start: 6, end: 18 };
export const PRACTICE_WINDOW_HOURS = 2;
/** How far ahead we forecast and plan. CAMS runs about 4 days ahead; 72 hours keeps clear of its far end. */
export const HORIZON_HOURS = 72;
export const TIME_ZONE = 'Asia/Kolkata';
