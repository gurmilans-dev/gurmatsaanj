// Constructed transcript/verse scenarios, not recordings or ASR accuracy labels.
const lines = [
  { verseId: 'opening', gurmukhi: 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ', transliteration: 'man too(n) jot saroop hai aapanaa mool pachhaan' },
  { verseId: 'next', gurmukhi: 'ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ ਸਤਿ ਸਰੂਪੁ ਹੈ', transliteration: 'satgur kee banee sat saroop hai' },
  { verseId: 'rahao', gurmukhi: 'ਹਰਿ ਕਾ ਨਾਮੁ ਸਦਾ ਸੁਖਦਾਈ ॥ ਰਹਾਉ ॥', transliteration: 'har kaa naam sadaa sukhdaaee rahaao' },
];
const group = (id, verses = lines, type = 'shabad') => ({ id, type, verses });
const current = group('current');
const track = (id, text, expectedLine, extra = {}) => ({ id, groups: [current], currentGroupId: 'current', currentLineIndex: 0,
  steps: [{ text, expectedLine, tracked: true }], ...extra });
const hold = (id, text) => track(id, text, 0, { steps: [{ text, expectedLine: 0, tracked: false }] });

// Artificial Latin words expose the confirmation control flow: initial-letter
// agreement is deliberately ambiguous. These are not Gurbani transliterations.
const ambiguous = Array.from({ length: 8 }, (_, index) => ({ verseId: `ambiguity-${index}`, gurmukhi: '', transliteration: 'hotel november oscar papa' }));
ambiguous[0] = { ...ambiguous[0], transliteration: 'royal simple ant bright cloud' };
ambiguous[6] = { ...ambiguous[6], transliteration: 'red silver alpha beta crimson delta' };
const ambiguousText = 'random strange another blue clever dark';
const far = (id, steps) => ({ id, groups: [group('ambiguous', ambiguous)], currentGroupId: 'ambiguous', currentLineIndex: 2, steps });
const boundaryGroups = [group('ang-10', [lines[0]], 'ang'), group('ang-11', [lines[1]], 'ang')];

export const cases = [
  track('gurmukhi-next', lines[1].gurmukhi, 1),
  track('devanagari-next', 'सतिगुर की बाणी सति सरूपु है', 1),
  track('mixed-script-next', 'सतिगुर की ਬਾਣੀ सति सरूपु है', 1),
  track('roman-next', lines[1].transliteration, 1),
  track('matra-drift-next', 'ਸਤਗੁਰ ਕੀ ਬਾਣੀ ਸਤ ਸਰੂਪ ਹੈ', 1),
  track('current-verse', lines[0].gurmukhi, 0),
  track('return-to-opening', lines[0].gurmukhi, 0, { currentLineIndex: 1 }),
  track('rahao-line', lines[2].gurmukhi, 2, { currentLineIndex: 1 }),
  hold('single-word-hold', 'ਸਤਿਗੁਰ'),
  hold('silence-hold', ''),
  hold('jaap-and-fillers-hold', 'ਜੀ ਹਾਂ ਵਾਹਿਗੁਰੂ'),
  hold('commentary-hold', 'ਅੱਜ ਅਸੀਂ ਆਪਣੇ ਘਰ ਦੀਆਂ ਗੱਲਾਂ ਬਾਰੇ ਸਮਝ ਰਹੇ ਹਾਂ'),
  hold('old-quote-before-new-commentary', `${lines[1].gurmukhi} ਫਿਰ ਅਸੀਂ ਆਪਣੇ ਘਰ ਦੀਆਂ ਗੱਲਾਂ ਬਾਰੇ ਸਮਝ ਰਹੇ ਹਾਂ`),
  { id: 'next-ang-boundary', groups: boundaryGroups, currentGroupId: 'ang-10', currentLineIndex: 0,
    steps: [{ text: lines[1].gurmukhi, expectedLine: 0, tracked: true, expectedNavigation: { groupId: 'ang-11', lineIndex: 0 } }] },
  { id: 'previous-ang-boundary', groups: boundaryGroups, currentGroupId: 'ang-11', currentLineIndex: 0,
    steps: [{ text: lines[0].gurmukhi, expectedLine: 0, tracked: true, expectedNavigation: { groupId: 'ang-10', lineIndex: 0 } }] },
  { id: 'stay-in-current-ang', groups: boundaryGroups, currentGroupId: 'ang-10', currentLineIndex: 0, stayInCurrentGroup: true,
    steps: [{ text: lines[1].gurmukhi, expectedLine: 0 }] },
  far('one-observation-cannot-confirm-itself', [{ text: ambiguousText, expectedLine: 2, tracked: false }]),
  far('same-text-rerender-is-not-confirmation', [
    { text: ambiguousText, expectedLine: 2, tracked: false },
    { text: ambiguousText, elapsed: 200, rerenderGroups: true, expectedLine: 2, tracked: false },
  ]),
  far('punctuation-revision-is-not-confirmation', [
    { text: ambiguousText, expectedLine: 2, tracked: false },
    { text: `${ambiguousText}.`, elapsed: 200, expectedLine: 2, tracked: false },
  ]),
  far('distinct-recognized-text-can-confirm', [
    { text: ambiguousText, expectedLine: 2, tracked: false },
    { text: 'regular strange another blue clever dark', elapsed: 200, expectedLine: 6, tracked: true },
  ]),
];
