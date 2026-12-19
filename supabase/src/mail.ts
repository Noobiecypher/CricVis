import type { Sub } from './store.js';

export interface Mail { to: string; subject: string; text: string }
export type SendMail = (m: Mail) => Promise<void>;

/** Links open the site, which then asks the API; so a mail scanner that opens links can't confirm or stop anything. */
export const confirmLink = (site: string, s: Sub) => `${site}?confirm-alert=${s.token}`;
export const stopLink = (site: string, s: Sub) => `${site}?stop-alert=${s.token}`;

export const confirmMail = (site: string, s: Sub, names: string): Mail => ({
  to: s.email,
  subject: 'Confirm your Clear Air Window alerts',
  text: [
    `Someone (hopefully you) asked us to email this address when the air clears at: ${names}.`,
    '', `Confirm here: ${confirmLink(site, s)}`,
    '', "If it wasn't you, ignore this email and nothing more will be sent.",
  ].join('\n'),
});

export const alertMail = (site: string, s: Sub, messages: { subject: string; body: string }[]): Mail => ({
  to: s.email,
  subject: messages.length === 1 ? messages[0].subject : `Clear Air Window: ${messages.length} of your grounds are clear now`,
  text: [messages.map((m) => m.body).join('\n\n'), '', `Plan a session: ${site}planner/`, `Stop these emails: ${stopLink(site, s)}`].join('\n'),
});
