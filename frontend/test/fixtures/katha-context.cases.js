// Constructed speech segments, not recorded audio or independently labelled ASR.
export const lines = [
  { verseId: 'a', gurmukhi: 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ', transliteration: 'man toon jot saroop hai aapanaa mool pachhaan' },
  { verseId: 'b', gurmukhi: 'ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ ਸਤਿ ਸਰੂਪੁ ਹੈ', transliteration: 'satgur kee banee sat saroop hai' },
  { verseId: 'c', gurmukhi: 'ਹਰਿ ਕਾ ਨਾਮੁ ਸਦਾ ਸੁਖਦਾਈ ॥ ਰਹਾਉ ॥', transliteration: 'har kaa naam sadaa sukhdaaee rahaao' },
];
const group = { id: 'current', type: 'shabad', verses: lines };
const step = (text, line, mode = 'reciting', extra = {}) => ({ text, line, mode, ...extra });
const explanation = (text, line = 0, extra) => step(text, line, 'explaining', extra);
const scene = (id, steps, extra = {}) => ({ id, groups: [group], currentGroupId: 'current', currentLineIndex: 0, steps, ...extra });
const a = lines[0].gurmukhi, b = lines[1].gurmukhi, c = lines[2].gurmukhi;
export const cases = [
  scene('punjabi-explanation-with-full-quote', [step(a, 0), explanation(`ਇਸ ਦਾ ਅਰਥ ਹੈ ${b}`), step(b, 1)]),
  scene('hindi-explanation-with-full-quote', [step(a, 0), explanation('इसका मतलब है सतिगुर की बाणी सति सरूपु है'), step('सतिगुर की बाणी सति सरूपु है', 1)]),
  scene('roman-explanation-with-full-quote', [step(lines[0].transliteration, 0), explanation(`is da matlab hai ${lines[1].transliteration}`), step(lines[1].transliteration, 1)]),
  scene('english-explanation-with-full-quote', [step(a, 0), explanation(`this means ${b}`), step(b, 1)]),
  scene('explanation-ends-in-short-quote', [step(a, 0), explanation('ਇਸ ਦਾ ਭਾਵ ਹੈ ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ'), step(b, 1)]),
  scene('implicit-explanation-with-short-quote', [step(a, 0), explanation('ਅਸੀਂ ਆਪਣੇ ਘਰ ਪਰਿਵਾਰ ਵਿੱਚ ਇਹ ਗੱਲ ਯਾਦ ਰੱਖੀਏ ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ'), step(b, 1)]),
  scene('same-segment-citation-revisions', [step(a, 0), explanation('ਇਸ ਦਾ ਅਰਥ ਹੈ ਸਤਿਗੁਰ ਕੀ', 0, { segment: 'comment' }), explanation(`ਇਸ ਦਾ ਅਰਥ ਹੈ ${b}`, 0, { segment: 'comment' }), step(b, 1)]),
  scene('read-and-explain-in-same-segment', [step(a, 0, 'reciting', { segment: 'one' }), explanation(`${a} ਇਸ ਦਾ ਅਰਥ ਹੈ ${b}`, 0, { segment: 'one' }), step(b, 1)]),
  scene('brief-quote-does-not-resume-explanation', [step(a, 0), explanation('ਇਸ ਦਾ ਮਤਲਬ ਸਾਡੇ ਜੀਵਨ ਨਾਲ ਜੁੜਿਆ ਹੋਇਆ ਹੈ'), explanation('ਸਤਿਗੁਰ ਕੀ'), explanation('ਸਤਿਗੁਰ ਕੀ'), step(b, 1)]),
  scene('partial-then-clear-resumption', [step(a, 0), explanation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ'), explanation('ਸਤਿਗੁਰ ਕੀ', 0, { segment: 'resume' }), step(b, 1, 'reciting', { segment: 'resume' })]),
  scene('read-whole-shabad-then-explain', [step(a, 0), step(b, 1), step(c, 2), explanation(`ਇਸ ਦਾ ਅਰਥ ਹੈ ${a}`, 2), step(a, 0)]),
  scene('whole-shabad-in-one-result', [step(`${a} ${b} ${c}`, 2), explanation('ਇਸ ਦਾ ਭਾਵ ਆਪਣੇ ਜੀਵਨ ਵਿੱਚ ਸਮਝਣਾ ਹੈ', 2), step(b, 1)]),
  scene('whole-reading-growing-in-one-segment', [step(a, 0, 'reciting', { segment: 'all' }), step(`${a} ${b}`, 1, 'reciting', { segment: 'all' }), step(`${a} ${b} ${c}`, 2, 'reciting', { segment: 'all' })]),
  scene('repeat-and-return-without-buttons', [step(a, 0), explanation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ'), step(a, 0), step(b, 1), step(a, 0)]),
  scene('rahao-after-commentary', [step(a, 0), explanation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ'), step(c, 2)]),
  scene('ordinary-commentary-without-cue', [step(a, 0), explanation('ਅੱਜ ਅਸੀਂ ਆਪਣੇ ਘਰ ਪਰਿਵਾਰ ਦੇ ਜੀਵਨ ਬਾਰੇ ਗੱਲ ਕਰ ਰਹੇ ਹਾਂ'), step(b, 1)]),
  scene('english-commentary-without-cue', [step(a, 0), explanation('we should remember our family and help each other every day'), step(b, 1)]),
  scene('filler-does-not-end-explanation', [step(a, 0), explanation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ'), explanation('ਜੀ ਹਾਂ ਵਾਹਿਗੁਰੂ'), step(b, 1)]),
  scene('explicit-reading-cue-with-quote', [step(a, 0), explanation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ'), step(`ਅੱਗੇ ਪੜ੍ਹਦੇ ਹਾਂ ${b}`, 1)]),
  scene('commentary-can-span-recognizer-restart', [step(a, 0), explanation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ'), explanation('ਸਤਿਗੁਰ ਕੀ', 0, { scope: 'restart' }), step(b, 1, 'reciting', { scope: 'restart' })]),
  scene('recent-finalized-quote-is-not-new-speech', [step(a, 0), explanation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ'), explanation('', 0, { changed: false, accumulated: `${a} ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ` }), step(b, 1)]),
  scene('matra-drift-resumes-reading', [step(a, 0), explanation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ'), step('ਸਤਗੁਰ ਕੀ ਬਾਣੀ ਸਤ ਸਰੂਪ ਹੈ', 1)]),
  scene('full-short-pangti-can-resume', [explanation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ'), step('ਸਤਿ ਨਾਮੁ', 1)], {
    groups: [{ ...group, verses: [lines[0], { verseId: 'short', gurmukhi: 'ਸਤਿ ਨਾਮੁ' }] }],
  }),
  scene('commentary-near-ang-boundary', [step(a, 0), explanation(`ਇਸ ਦਾ ਅਰਥ ਹੈ ${b}`), step(b, 0, 'reciting', { navigation: 'ang-11' })], {
    currentGroupId: 'ang-10', groups: [{ id: 'ang-10', type: 'ang', ang: 10, verses: [lines[0]] }, { id: 'ang-11', type: 'ang', ang: 11, verses: [lines[1]] }],
  }),
  scene('stay-on-current-ang-still-applies', [step(a, 0), explanation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ'), step(b, 0)], {
    stayInCurrentGroup: true, currentGroupId: 'ang-10', groups: [{ id: 'ang-10', type: 'ang', ang: 10, verses: [lines[0]] }, { id: 'ang-11', type: 'ang', ang: 11, verses: [lines[1]] }],
  }),
];
