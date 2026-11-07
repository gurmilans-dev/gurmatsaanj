/**
 * Constructed ranking fixtures, not recordings or verified BaniDB records.
 * rawSearch responses are supplied explicitly: this measures selection from
 * retrieved verses, not upstream recall, speech accuracy, or live latency.
 */
const MAN = 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ';
const SEWA = 'ਸਤਿਗੁਰ ਕੀ ਸੇਵਾ ਸਫਲ ਹੈ';
const PREFIX = 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ';

function verse(shabadId, verseId, gurmukhi, extra = {}) {
  return {
    shabadId, verseId, gurmukhi, lineNo: null, pageNo: null,
    transliteration: '', translationEn: '', translationPa: '',
    sourceId: 'G', writerId: 1, raagId: 2,
    source: 'Fixture source', writer: 'Fixture writer', raag: 'Fixture raag',
    vishraams: null, ...extra,
  };
}

function rankingCase(id, transcript, exactText, options = {}) {
  const target = verse('fixture-target', 'target-best', exactText, options.targetExtra);
  const weak = verse('fixture-target', 'target-weak', SEWA, options.weakExtra);
  const competitor = verse('fixture-competitor', 'competitor', options.competitorText || PREFIX,
    options.competitorExtra);
  const rows = options.exactFirst ? [target, weak, competitor] : [weak, competitor, target];
  return {
    id, transcript, filters: options.filters || {},
    batches: options.batches || [rows],
    expectedTarget: { shabadId: 'fixture-target', verseId: 'target-best' },
    expectedCount: options.expectedCount ?? 2,
    ...(options.minimumConfidence != null ? { minimumConfidence: options.minimumConfidence } : {}),
  };
}

const cases = [
  rankingCase('audit-exact-verse-last', MAN, MAN, { minimumConfidence: 100 }),
  rankingCase('exact-verse-first-control', MAN, MAN, { exactFirst: true, minimumConfidence: 100 }),
  rankingCase('exact-verse-in-later-query', MAN, MAN, {
    batches: [[verse('fixture-target', 'target-weak', SEWA), verse('fixture-competitor', 'competitor', PREFIX)],
      [verse('fixture-target', 'target-best', MAN)]], minimumConfidence: 100,
  }),
  rankingCase('gobind-phrase', 'ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਸੰਗਿ ਨਾਮਦੇਉ ਮਨੁ ਲੀਣਾ', 'ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਸੰਗਿ ਨਾਮਦੇਉ ਮਨੁ ਲੀਣਾ', {
    competitorText: 'ਗੋਬਿੰਦ ਗੋਬਿੰਦ ਜਪਿ ਮਨ ਪਿਆਰੇ', minimumConfidence: 100,
  }),
  rankingCase('rahao-phrase', 'ਹਰਿ ਜਨ ਬੋਲਤ ਸ੍ਰੀ ਰਾਮ ਨਾਮਾ', 'ਹਰਿ ਜਨ ਬੋਲਤ ਸ੍ਰੀ ਰਾਮ ਨਾਮਾ ॥ ਰਹਾਉ ॥', {
    competitorText: 'ਹਰਿ ਜਨ ਬੋਲਤ ਰਾਮ ਨਾਮ',
  }),
  rankingCase('anand-phrase', 'ਅਨੰਦੁ ਭਇਆ ਮੇਰੀ ਮਾਏ ਸਤਿਗੁਰੂ ਮੈ ਪਾਇਆ', 'ਅਨੰਦੁ ਭਇਆ ਮੇਰੀ ਮਾਏ ਸਤਿਗੁਰੂ ਮੈ ਪਾਇਆ', {
    competitorText: 'ਅਨੰਦੁ ਭਇਆ ਸਤਿਗੁਰੂ ਪਾਇਆ', minimumConfidence: 100,
  }),
  rankingCase('roman-transcript', 'man toon jot saroop hai apna mool pachhan', MAN, {
    targetExtra: { transliteration: 'man toon jot saroop hai apna mool pachhan' },
    competitorExtra: { transliteration: 'man toon jot saroop hai' }, minimumConfidence: 100,
  }),
  rankingCase('devanagari-transcript', 'मन तूं जोति सरूपु है आपणा मूलु पछाणु', MAN),
  rankingCase('matra-drift', 'ਮਨ ਤੂ ਜੋਤ ਸਰੂਪ ਹੈ ਆਪਣਾ ਮੂਲ ਪਛਾਣ', MAN),
  rankingCase('duplicate-query-hits', MAN, MAN, {
    batches: [[verse('fixture-target', 'target-weak', SEWA), verse('fixture-competitor', 'competitor', PREFIX)],
      Array.from({ length: 12 }, () => verse('fixture-target', 'target-best', MAN)),
      [verse('fixture-target', 'target-best', MAN)]], minimumConfidence: 100,
  }),
  {
    id: 'numeric-and-string-shabad-id', transcript: MAN,
    batches: [[verse(81234, 'target-weak', SEWA), verse('81234', 'target-best', MAN)]],
    expectedTarget: { shabadId: '81234', verseId: 'target-best' }, expectedCount: 1, minimumConfidence: 100,
  },
  {
    id: 'same-text-different-shabads', transcript: MAN,
    batches: [[verse('fixture-z', 'z', MAN), verse('fixture-a', 'a', MAN)]],
    expectedIds: ['fixture-a', 'fixture-z'], expectedCount: 2,
  },
  {
    id: 'same-shabad-tied-verses', transcript: MAN,
    batches: [[verse('fixture-target', 'verse-z', MAN), verse('fixture-target', 'verse-a', MAN)]],
    expectedTarget: { shabadId: 'fixture-target', verseId: 'verse-a' }, expectedCount: 1, minimumConfidence: 100,
  },
  ...[
    ['source-filter', { source: 'G' }, { sourceId: 'D' }],
    ['writer-filter', { writer: '1' }, { writerId: 9 }],
    ['raag-filter', { raag: '2' }, { raagId: 9 }],
  ].map(([id, filters, excluded]) => rankingCase(id, MAN, MAN, {
    filters,
    batches: [[verse('fixture-excluded', 'excluded', MAN, excluded),
      verse('fixture-target', 'target-weak', SEWA), verse('fixture-competitor', 'competitor', PREFIX),
      verse('fixture-target', 'target-best', MAN)]], minimumConfidence: 100,
  })),
  {
    id: 'filter-before-shabad-grouping', transcript: MAN, filters: { source: 'G' },
    batches: [[verse('fixture-target', 'wrong-source', MAN, { sourceId: 'D' }),
      verse('fixture-target', 'target-best', MAN)]],
    expectedTarget: { shabadId: 'fixture-target', verseId: 'target-best' }, expectedCount: 1, minimumConfidence: 100,
  },
  {
    id: 'unknown-filter-metadata-compatible', transcript: MAN, filters: { source: 'G', writer: '1', raag: '2' },
    batches: [[verse('fixture-target', 'target-best', MAN, { sourceId: null, writerId: null, raagId: null })]],
    expectedTarget: { shabadId: 'fixture-target', verseId: 'target-best' }, expectedCount: 1,
  },
  { id: 'empty-results', transcript: MAN, batches: [[]], expectedCount: 0 },
  { id: 'one-word-no-search', transcript: 'ਮਨ', batches: [[verse('fixture-target', 'target-best', MAN)]], expectedCount: 0, expectedRequests: 0 },
  {
    id: 'missing-shabad-id', transcript: MAN,
    batches: [[verse(null, 'unknown', MAN), verse('fixture-target', 'target-best', MAN)]],
    expectedTarget: { shabadId: 'fixture-target', verseId: 'target-best' }, expectedCount: 1,
  },
  {
    id: 'result-limit-and-tie-order', transcript: MAN,
    batches: [Array.from({ length: 12 }, (_, i) => verse(`fixture-${String(12 - i).padStart(2, '0')}`, 'same', MAN))],
    expectedCount: 10,
    expectedIds: Array.from({ length: 10 }, (_, i) => `fixture-${String(i + 1).padStart(2, '0')}`),
  },
  {
    id: 'weak-suggestion-retained', transcript: MAN,
    batches: [[verse('fixture-weak', 'weak', SEWA)]],
    expectedTarget: { shabadId: 'fixture-weak', verseId: 'weak' }, expectedCount: 1,
  },
  {
    id: 'same-verse-better-transliteration', transcript: 'man toon jot saroop hai apna mool pachhan',
    batches: [[verse('fixture-target', 'target-best', MAN),
      verse('fixture-target', 'target-best', MAN, { transliteration: 'man toon jot saroop hai apna mool pachhan' })]],
    expectedTarget: { shabadId: 'fixture-target', verseId: 'target-best' }, expectedCount: 1, minimumConfidence: 100,
  },
];

module.exports = { cases, MAN, SEWA, verse };
