/**
 * Constructed retrieval routes, not verified BaniDB records or audio labels.
 * A hit is returned only for the stated phrase, search type, and filters.
 * Expected suffixes are explicit so the fixture does not reuse the planner.
 */
const MAN = 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ';
const ROMAN = 'man toon jot saroop hai apna mool pachhan';
const GURMUKHI_SUFFIXES = [
  'ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ',
  'ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ',
  'ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ',
  'ਮੂਲੁ ਪਛਾਣੁ',
];
const ROMAN_SUFFIXES = [
  'jot saroop hai apna mool pachhan',
  'hai apna mool pachhan',
  'apna mool pachhan',
  'mool pachhan',
];
const GURMUKHI_INITIALS = ['ਤਜਸਹਆਮਪ', 'ਜਸਹਆਮਪ', 'ਸਹਆਮਪ', 'ਹਆਮਪ', 'ਆਮਪ'];
const ROMAN_INITIALS = ['tjshamp', 'jshamp', 'shamp', 'hamp', 'amp'];

function row(shabadId, verseId, gurmukhi, extra = {}) {
  return { shabadId, verseId, gurmukhi, transliteration: '', sourceId: 'G', writerId: 1, raagId: 2, ...extra };
}
const TARGET = row('fixture-target', 'target-best', MAN, { transliteration: ROMAN });
// Keep ranking unambiguous here: the separate immutable ranking suite covers
// near matches and ties. This suite isolates whether retrieval finds a hit.
const COMPETITOR = row('fixture-competitor', 'competitor', 'ਸਤਿਗੁਰ ਕੀ ਸੇਵਾ ਸਫਲ ਹੈ', {
  transliteration: 'satgur kee seva safal hai',
});
const queries = (phrases, searchType) => phrases.map(query => ({ query, searchType }));
const initials = (phrases) => phrases.flatMap(query => [{ query, searchType: 0 }, { query, searchType: 7 }]);

function retrievalCase(id, transcript, suffixes, targetQuery, options = {}) {
  const searchType = options.searchType ?? 2;
  const filters = options.filters || {};
  const targetRoute = typeof targetQuery === 'string' ? { query: targetQuery, searchType } : targetQuery;
  return {
    id, transcript, filters,
    responses: [
      { ...targetRoute, filters, results: options.targetRows || [TARGET] },
      { query: options.competitorQuery || 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ', searchType, filters, results: [COMPETITOR] },
    ],
    requiredSuffixes: queries(suffixes, searchType),
    expectedWordPrefix: queries(suffixes, searchType),
    expectedTarget: { shabadId: 'fixture-target', verseId: 'target-best' },
    expectedCount: 2,
    ...(options.initials ? { expectedInitials: initials(options.initials) } : {}),
    ...(options.forbiddenQueryFragment ? { forbiddenQueryFragment: options.forbiddenQueryFragment } : {}),
  };
}

const cases = [
  ...GURMUKHI_SUFFIXES.map((suffix, i) => retrievalCase(
    `gurmukhi-suffix-${[6, 4, 3, 2][i]}`, MAN, GURMUKHI_SUFFIXES, suffix, { initials: GURMUKHI_INITIALS }
  )),
  ...ROMAN_SUFFIXES.map((suffix, i) => retrievalCase(
    `roman-suffix-${[6, 4, 3, 2][i]}`, ROMAN, ROMAN_SUFFIXES, suffix,
    { searchType: 4, competitorQuery: 'man toon jot saroop hai apna', initials: ROMAN_INITIALS }
  )),
  // The existing transliterator maps Devanagari ं to bindi (ਂ), not tippi (ੰ).
  retrievalCase('devanagari-normalization', 'मन तूं जोति सरूपु है आपणा मूलु पछाणु', GURMUKHI_SUFFIXES, 'ਮੂਲੁ ਪਛਾਣੁ', {
    competitorQuery: 'ਮਨ ਤੂਂ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ',
  }),
  retrievalCase('two-word-control', 'ਮਨ ਤੂੰ', ['ਮਨ ਤੂੰ'], 'ਮਨ ਤੂੰ', { competitorQuery: 'ਮਨ ਤੂੰ' }),
  retrievalCase('roman-two-short-words', 'tu hi', ['tu hi'], 'tu hi', {
    searchType: 4, competitorQuery: 'tu hi',
    targetRows: [{ ...TARGET, gurmukhi: 'ਤੂੰ ਹੀ', transliteration: 'tu hi' }],
  }),
  retrievalCase('three-word-control', 'ਮਨ ਤੂੰ ਜੋਤਿ', ['ਮਨ ਤੂੰ ਜੋਤਿ', 'ਤੂੰ ਜੋਤਿ'], 'ਤੂੰ ਜੋਤਿ', { competitorQuery: 'ਮਨ ਤੂੰ ਜੋਤਿ' }),
  retrievalCase('five-word-input', 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ', [
    'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ', 'ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ', 'ਜੋਤਿ ਸਰੂਪੁ ਹੈ', 'ਸਰੂਪੁ ਹੈ',
  ], 'ਸਰੂਪੁ ਹੈ', { competitorQuery: 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ' }),
  retrievalCase('long-transcript-tail', `${'discarded context '.repeat(12)}${MAN}`, GURMUKHI_SUFFIXES, 'ਮੂਲੁ ਪਛਾਣੁ', {
    forbiddenQueryFragment: 'discarded',
  }),
  retrievalCase('distinctive-newest-word', 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਬਿਲਾਵਲੁ', [
    'ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਬਿਲਾਵਲੁ', 'ਹੈ ਆਪਣਾ ਮੂਲੁ ਬਿਲਾਵਲੁ', 'ਆਪਣਾ ਮੂਲੁ ਬਿਲਾਵਲੁ', 'ਮੂਲੁ ਬਿਲਾਵਲੁ',
  ], 'ਮੂਲੁ ਬਿਲਾਵਲੁ', {
    targetRows: [{ ...TARGET, gurmukhi: 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਬਿਲਾਵਲੁ', transliteration: '' }],
  }),
  retrievalCase('repeated-words', 'ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ', [
    'ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ', 'ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ', 'ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ', 'ਗੋਬਿੰਦ ਗੋਬਿੰਦ',
  ], 'ਗੋਬਿੰਦ ਗੋਬਿੰਦ', {
    competitorQuery: 'ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਗੋਬਿੰਦ',
    targetRows: [{ ...TARGET, gurmukhi: 'ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਸੰਗਿ ਨਾਮਦੇਉ ਮਨੁ ਲੀਣਾ', transliteration: '' }],
  }),
  retrievalCase('omitted-word-fallback', 'ਮਨ ਗਲਤ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ', GURMUKHI_SUFFIXES,
    'ਮਨ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ', { competitorQuery: 'ਮਨ ਗਲਤ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ' }),
  retrievalCase('gurmukhi-initials-fallback', MAN, GURMUKHI_SUFFIXES,
    { query: 'ਤਜਸਹਆਮਪ', searchType: 0 }, { initials: GURMUKHI_INITIALS }),
  retrievalCase('roman-anywhere-initials-fallback', ROMAN, ROMAN_SUFFIXES,
    { query: 'tjshamp', searchType: 7 },
    { searchType: 4, competitorQuery: 'man toon jot saroop hai apna', initials: ROMAN_INITIALS }),
  retrievalCase('all-filters-forwarded', MAN, GURMUKHI_SUFFIXES, 'ਮੂਲੁ ਪਛਾਣੁ', {
    filters: { source: 'G', writer: '1', raag: '2' },
    targetRows: [{ ...TARGET, shabadId: 'fixture-excluded', verseId: 'wrong-source', sourceId: 'D' }, TARGET],
    initials: GURMUKHI_INITIALS,
  }),
  {
    id: 'empty-retrieval', transcript: MAN, responses: [], expectedCount: 0,
    requiredSuffixes: queries(GURMUKHI_SUFFIXES, 2), expectedWordPrefix: queries(GURMUKHI_SUFFIXES, 2),
  },
  {
    id: 'one-word-no-search', transcript: 'ਮਨ', responses: [], expectedCount: 0,
    requiredSuffixes: [], expectedWordPrefix: [], expectedRequests: 0,
  },
];

module.exports = { cases, MAN, GURMUKHI_SUFFIXES };
