/** Which city of the NCR each ground is in, for the planner's city filter. Grounds not listed are in Delhi. */
export const CITIES = ['Delhi', 'Noida', 'Gurugram', 'Faridabad', 'Ghaziabad', 'Sonipat'] as const;
export type City = (typeof CITIES)[number];

const CITY_OF: Record<string, City> = {
  'amity-noida': 'Noida', 'noida-stadium': 'Noida', 'noida-sec79': 'Noida', 'hare-krishna': 'Noida',
  'tau-devi-lal': 'Gurugram',
  'nahar-singh': 'Faridabad', surajkund: 'Faridabad',
  'jns-ghaziabad': 'Ghaziabad',
  'chhotu-ram': 'Sonipat',
};

export const cityOf = (id: string): City => CITY_OF[id] ?? 'Delhi';
