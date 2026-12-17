// "Formalize": puts a message into the respectful form of a medieval letter. Rule-based and on this device: it opens with "My lord of …",
// writes out contractions, swaps a few modern words for older ones, tidies the sentences and closes with the sender's style.
// Running it twice changes nothing more.
const FIX: [RegExp, string][] = [
  [/\bcan['’]t (we|you|they|he|she|i)\b/gi, 'can $1 not'], [/\bcan['’]t\b/gi, 'cannot'], [/\bwon['’]t\b/gi, 'will not'], [/\bshan['’]t\b/gi, 'shall not'],
  [/\b(do|does|did|is|are|was|were|have|has|had|would|should|could|must)n['’]t\b/gi, '$1 not'],
  [/\bi['’]m\b/gi, 'I am'], [/\bi['’]ve\b/gi, 'I have'], [/\bi['’]ll\b/gi, 'I shall'], [/\bi['’]d\b/gi, 'I would'],
  [/\b(you|we|they)['’]re\b/gi, '$1 are'], [/\b(you|we|they)['’]ve\b/gi, '$1 have'], [/\b(you|we|they)['’]ll\b/gi, '$1 shall'], [/\b(you|we|they)['’]d\b/gi, '$1 would'],
  [/\bit['’]s\b/gi, 'it is'], [/\bthat['’]s\b/gi, 'that is'], [/\bthere['’]s\b/gi, 'there is'], [/\blet['’]s\b/gi, 'let us'],
  [/(?<!I )\bthank you\b/gi, 'I thank you'], [/(?<!my )\bthanks\b/gi, 'my thanks'], [/\b(ok|okay)\b/gi, 'very well'], [/\byeah\b|\byep\b|\byes\b/gi, 'aye'],
  [/\bwanna\b/gi, 'wish to'], [/\bgonna\b/gi, 'shall'], [/\bwant to\b/gi, 'wish to'], [/\bwant\b/gi, 'desire'], [/\bneed\b/gi, 'require'],
  [/\bhelp\b/gi, 'aid'], [/\bguys\b/gi, 'lords'], [/\bbuddy\b/gi, 'friend'], [/\basap\b/gi, 'with all haste'], [/\bplease\b/gi, 'pray'],
  [/\bmessage\b/gi, 'letter'], [/\bdeal\b/gi, 'accord'], [/\btalk\b/gi, 'parley'], [/\bsoon as possible\b/gi, 'soon as may be'],
  [/\bi\b/g, 'I'],
];
const GREETING = /^\s*(hi|hello|hey|yo|dear|greetings)\b[^,.!\n]*[,.!]?\s*/i;
const SALUTED = /^\s*(my (lord|lady)|to the|to my)\b/i;
const CLOSED = /\b(your (humble |loyal |faithful )?(servant|vassal)|i remain|in good faith|god keep you)\b/i;

export function formalize(raw: string, o: { to: string; from: string }): string {
  let s = raw.replace(/\r/g, '').trim();
  if (!s) return s;
  if (!SALUTED.test(s)) s = s.replace(GREETING, '');
  for (const [re, rep] of FIX) s = s.replace(re, rep);
  // capital letters at the start of each sentence, a full stop at the end of each paragraph
  s = s.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => {
    if (CLOSED.test(p)) return p;
    p = p.replace(/[ \t]+/g, ' ').replace(/(^|[.!?]\s+)([a-z])/g, (_, a, b) => a + b.toUpperCase());
    return /[.!?:,]$/.test(p) || /^my (lord|lady)\b[^.]*$/i.test(p) && p.length < 40 ? p : p + '.';
  }).join('\n\n');
  if (!SALUTED.test(s)) s = `My lord of ${o.to},\n\n${s}`;
  else s = s.replace(/^(my (lord|lady)[^,\n]*)(,?)\s*(?=\S)/i, (_, a) => a.replace(/^m/, 'M') + ',\n\n');
  if (!CLOSED.test(s)) s += `\n\nI remain, my lord, your faithful servant,\n${o.from}`;
  return s.replace(/\n{3,}/g, '\n\n');
}
