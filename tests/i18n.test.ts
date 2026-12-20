import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { PM25_BANDS, bandFor } from '../shared/aqi';
import { BUCKETS } from '../shared/accuracy';
import { FESTIVALS } from '../shared/festivals';
import { GROUNDS } from '../shared/grounds';
import { FLAG_TEXT } from '../shared/weather';
import { CITIES } from '../src/cities';
import { NEAREST_METRO } from '../src/metro';
import { HI } from '../src/i18n/hi';

/** Every piece of English handed to t, tx or k (also imported as tr and key) anywhere in the site. */
function keysInCode(): Set<string> {
  const out = new Set<string>();
  const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.startsWith('i18n/hi'));
  for (const f of files) {
    const src = ts.createSourceFile(f, readFileSync(`src/${f}`, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (n: ts.Node) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['t', 'tr', 'tx', 'k', 'key'].includes(n.expression.text) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) out.add(n.arguments[0].text);
      ts.forEachChild(n, visit);
    };
    visit(src);
  }
  return out;
}

/** English that lives in shared data, or comes from the server, and is translated where it is shown. */
const fromData = () => [
  ...[...PM25_BANDS, bandFor(null)].flatMap((b) => [b.category, b.advice]),
  ...Object.values(FLAG_TEXT),
  ...FESTIVALS.flatMap((f) => [f.name, f.why]),
  ...GROUNDS.flatMap((g) => [g.name, g.campus, ...(g.contact ? [g.contact.label] : [])]),
  ...CITIES, ...BUCKETS.map((b) => b.label),
  ...Object.values(NEAREST_METRO).flat().flatMap((m) => m.lines),
  ...[...readFileSync('shared/estimate.ts', 'utf8').matchAll(/confidenceReason(?:: | = )'([^']+)'/g)].map((m) => m[1]),
  ...['', 'planner/'].map((p) => /<title>(.*?)<\/title>/.exec(readFileSync(`${p}index.html`, 'utf8'))![1]),
];

const all = () => new Set([...keysInCode(), ...fromData()]);

it('has Hindi for every piece of text on the site', () => {
  expect([...all()].filter((s) => !HI[s])).toEqual([]);
});

it('keeps every placeholder in the Hindi', () => {
  const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const [en, hi] of Object.entries(HI)) expect(names(hi), en).toEqual(names(en));
});

it('has no leftover Hindi for text that is gone', () => {
  const used = all();
  const server = readFileSync('supabase/src/api.ts', 'utf8');
  expect(Object.keys(HI).filter((s) => !used.has(s) && !server.includes(s))).toEqual([]);
});
