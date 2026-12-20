/**
 * The site in English and Hindi. The English text in the code is the key: t('Near me') gives the Hindi when Hindi is on,
 * and the English otherwise. The Hindi dictionary (hi.ts) is downloaded only when it is needed.
 * tests/i18n.test.ts fails if any text passed to t, tx or k has no Hindi.
 */
import { createElement, Fragment, type ReactNode } from 'react';

export type Lang = 'en' | 'hi';
const KEY = 'cav-lang';

/** Chosen by the script in each page's <head> (?lang=hi in the address, else the last choice on this device). */
export const lang: Lang = typeof document !== 'undefined' && document.documentElement.lang === 'hi' ? 'hi' : 'en';

let dict: Record<string, string> = {};

/** Run `start` once the language is ready: at once in English, after the dictionary arrives in Hindi. */
export function withLanguage(start: () => void) {
  if (lang === 'en') { start(); return; }
  import('./hi').then((m) => {
    dict = m.HI;
    if (dict[document.title]) document.title = dict[document.title];
  }).catch(() => { /* no dictionary: the page still works, in English */ }).finally(start);
}

type Vars = Record<string, string | number | null | undefined>;

/** Translate a sentence. {name} in the text is filled in from `vars`, so each language can put it where it belongs. */
export function t(en: string, vars?: Vars): string {
  const s = dict[en] ?? en;
  return vars ? s.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? '')) : s;
}

/** The same, for sentences with links, buttons or bold text inside them. */
export function tx(en: string, nodes: Record<string, ReactNode>): ReactNode {
  const parts = (dict[en] ?? en).split(/\{(\w+)\}/);
  return createElement(Fragment, null, ...parts.map((p, i) => (i % 2 ? nodes[p] : p)));
}

/** Marks text kept in a constant, to be translated where it is shown with t(). */
export const k = <T extends string>(en: T): T => en;

/** Messages the server writes with a name or address inside them. */
const SERVER = [
  k('Check {who} for a link to confirm your alerts.'),
  k('Alerts are on for {who}.'),
];
/** Translate a message that came from the server; anything unknown is shown as it came. */
export function fromServer(msg: string): string {
  if (lang === 'en') return msg;
  if (dict[msg]) return dict[msg];
  for (const s of SERVER) {
    const [a, b] = s.split('{who}');
    if (msg.startsWith(a) && msg.endsWith(b)) return t(s, { who: msg.slice(a.length, msg.length - b.length).split(', ').map((w) => t(w)).join(', ') });
  }
  return msg;
}

/** Remember the choice and reload the same page in it. The address keeps the ground, city and section. */
export function switchLanguage(to: Lang) {
  try { localStorage.setItem(KEY, to); } catch { /* private mode: the address carries it */ }
  const url = new URL(location.href);
  url.searchParams.set('lang', to);
  location.replace(url);
}
