import { transliterateDevanagari } from './transliterateDevanagari';

// Intent is inferred locally from fresh words, canonical alignment and discourse
// cues. Scores are evidence measures, not probabilities of a speaker's intent.
const MATRAS = /[\u0A3C\u0A3E-\u0A42\u0A47-\u0A4D\u0A51\u0A70\u0A71]/g;
const NOISE = new Set(['ji', 'jee', 'haan', 'han', 'waheguru', 'vahiguru', 'wahiguru', 'vaheguru', 'rahao', 'rahaao', 'ਜੀ', 'ਹਾਂ', 'ਵਾਹਿਗੁਰੂ', 'ਰਹਾਉ']);
function tokens(text) {
  return transliterateDevanagari(text).toLowerCase().replace(/[()]/g, '').replace(/[^\u0A00-\u0A7Fa-z\s]/g, ' ')
    .split(/\s+/).filter(Boolean).map(raw => ({ raw, key: raw.replace(MATRAS, '') }))
    .filter(token => token.key && !NOISE.has(token.raw));
}
const normalize = text => tokens(text).map(token => token.key).join(' ');
const EXPLANATION = [
  'ਇਸ ਦਾ ਅਰਥ', 'ਇਸਦਾ ਅਰਥ', 'ਦਾ ਮਤਲਬ', 'ਇਸਦਾ ਮਤਲਬ', 'ਇਸ ਦਾ ਭਾਵ', 'ਭਾਵ ਇਹ ਹੈ', 'ਕਹਿਣ ਦਾ ਭਾਵ',
  'ਮਤਲਬ ਇਹ', 'ਮਤਲਬ ਕਿ', 'ਸਮਝੋ', 'ਉਦਾਹਰਨ', 'ਮਿਸਾਲ',
  'इसका मतलब', 'इसका अर्थ', 'इस का अर्थ', 'इस का मतलब', 'अर्थ यह है', 'समझिए', 'उदाहरण',
  'is da arth', 'isda arth', 'is da matlab', 'isda matlab', 'iska matlab', 'iska arth', 'bhaav eh', 'bhav eh',
  'this means', 'the meaning', 'it means', 'in other words', 'for example', 'let me explain',
].map(normalize);
const READING = [
  'ਅੱਗੇ ਪੜ੍ਹਦੇ ਹਾਂ', 'ਹੁਣ ਪੜ੍ਹਦੇ ਹਾਂ', 'ਅਗਲੀ ਪੰਕਤੀ', 'ਅਗਲੀ ਪੰਗਤੀ',
  'अब पढ़ते हैं', 'अगली पंक्ति', 'agge parhde haan', 'next line', 'let us read',
].map(normalize);
function lastCue(text, phrases) {
  const padded = ` ${text} `;
  return Math.max(-1, ...phrases.map(phrase => padded.lastIndexOf(` ${phrase} `)));
}

function similar(a, b) {
  if (a === b) return true;
  // Limited spelling drift; initials and unordered shared words are not
  // sufficient to classify a new utterance as recitation.
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, differences = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++differences > 1) return false;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return differences + (i < a.length || j < b.length ? 1 : 0) <= 1;
}

export function buildKathaSpeechIndex(groups) {
  const rows = (groups || []).flatMap(group => (group.verses || []).map((verse, lineIndex) => ({
    groupId: String(group.id), lineIndex,
    g: tokens(verse.gurmukhi).map(token => token.key),
    r: tokens(verse.transliteration).map(token => token.key),
  })));
  return rows.map((row, index) => ({ ...row,
    windows: ['g', 'r'].map(script => rows.slice(index, index + 3).flatMap(item => item[script].map(key => ({ key, row: item, length: item[script].length })))),
  }));
}

function alignment(query, index, current) {
  const scriptIndex = query.some(token => /[\u0A00-\u0A7F]/.test(token.key)) ? 0 : 1;
  let best = { matchedWords: 0, targetWords: 0, lineWords: 0, targets: new Set() };
  for (const entry of index) {
    const window = entry.windows[scriptIndex];
    for (let size = Math.min(query.length, window.length, 24); size >= Math.max(2, best.matchedWords); size--) {
      const suffix = query.slice(-size);
      for (let start = 0; start + size <= window.length; start++) {
        if (!suffix.every((token, offset) => similar(token.key, window[start + offset].key))) continue;
        const target = window[start + size - 1];
        const key = `${target.row.groupId}:${target.row.lineIndex}`;
        if (size > best.matchedWords) best = { matchedWords: size, targets: new Set() };
        best.targets.add(key);
        // Stable preference for the current/nearest line; the existing matcher
        // still makes the final decision with all locality and boundary gates.
        const distance = target.row.groupId === String(current.groupId) ? Math.abs(target.row.lineIndex - current.lineIndex) : 100;
        if (best.distance == null || distance < best.distance) {
          best = { ...best, distance, groupId: target.row.groupId, lineIndex: target.row.lineIndex,
            lineWords: target.length, targetWords: window.slice(start, start + size).filter(token => token.row === target.row).length };
        }
        break;
      }
    }
  }
  return { ...best, unique: best.targets.size === 1 };
}

export function createKathaSpeechContext() {
  return { mode: 'listening', reason: 'waiting-for-speech', allowMatch: false, revisionId: null, matchText: '', holdForExplanation: false };
}

export function assessKathaSpeech(previous, observation, index, current, evidence = null) {
  // Older text-only callers retain the established tracker. Production Katha
  // receives native segment text, rather than the accumulated session transcript.
  if (typeof observation?.text !== 'string') return null;
  const revisionId = `${observation.scope}:${observation.id}`;
  if (previous.revisionId === revisionId) return previous;
  let query = tokens(observation.text).slice(-64);
  const text = query.map(token => token.key).join(' ');
  const segmentKey = `${observation.scope}:${observation.utteranceId}`;
  const now = observation.at ?? Date.now();
  const base = { ...previous, revisionId, segmentKey, matchText: '', allowMatch: false, pending: null };
  if (observation.hasChangedResult === false || !query.length) return { ...base, explanationAnchor: null, reason: 'no-new-speech' };
  const explanationCue = lastCue(text, EXPLANATION);
  const readingCue = lastCue(text, READING);
  // Let the original fuzzy matcher follow fresh speech before demanding a
  // second, nearly exact alignment. ASR errors and short native segments are
  // normal. This path never lowers the matcher's existing movement gates.
  if (evidence?.accepted && explanationCue < 0 && evidence.overlap >= 60) {
    const freshEnough = evidence.nativeWords >= 2 || (evidence.nativeWords >= 1 && evidence.exact >= 82 && evidence.matchWords >= 2);
    const resumeEnough = !previous.holdForExplanation || (query.length >= 3 && evidence.nativeWords >= 2 && evidence.overlap >= 75);
    const script = query.some(token => /[\u0A00-\u0A7F]/.test(token.key)) ? 'g' : 'r';
    const vocabularyCoverage = query.filter(token => index.some(row => row[script].some(key => similar(token.key, key)))).length / query.length;
    if (freshEnough && resumeEnough && vocabularyCoverage >= 0.6) {
      return { ...base, mode: 'reciting', reason: 'matcher-recitation', allowMatch: true, holdForExplanation: false, explanationAnchor: null };
    }
  }
  let quote = alignment(query, index, current);
  // Browsers may finalize one Pangti in several short result segments. Join
  // only canonical fragments from distinct segments in the same recent scope.
  const pending = previous.pending;
  if (explanationCue < 0 && pending && pending.scope === observation.scope && pending.segmentKey !== segmentKey &&
    now - pending.at <= 4000 && quote.matchedWords === query.length && quote.matchedWords >= 2) {
    const combined = [...pending.tokens, ...query].slice(-24);
    const combinedQuote = alignment(combined, index, current);
    if (combinedQuote.matchedWords === combined.length) { query = combined; quote = combinedQuote; }
  }
  const coverage = quote.matchedWords / query.length;
  const wholeShortLine = quote.unique && quote.lineWords <= 3 && quote.targetWords === quote.lineWords && quote.matchedWords >= 2;
  const pure = coverage >= 0.8;
  const wholeSuffix = quote.matchedWords >= 5 && quote.targetWords / quote.lineWords >= 0.7;
  const contextualQuote = { matchedWords: quote.matchedWords, coverage: Math.round(coverage * 100),
    groupId: quote.groupId || null, lineIndex: quote.lineIndex ?? -1, unique: quote.unique };
  const result = { ...base, quote: contextualQuote };
  // One browser result can contain the reading followed immediately by its
  // explanation. Recover a complete leading quotation before holding it.
  // Explanatory framing BEFORE a quotation never takes this path.
  if (coverage < 0.8 && query.length >= 7 && alignment(query.slice(0, 3), index, current).matchedWords === 3) {
    for (let size = Math.min(24, query.length - 3); size >= 4; size--) {
      const prefix = query.slice(0, size);
      const leading = alignment(prefix, index, current);
      const prefixLength = prefix.map(token => token.key).join(' ').length;
      if (leading.matchedWords === size && leading.targetWords / leading.lineWords >= 0.8 &&
        (explanationCue > prefixLength || (explanationCue < 0 && query.length - size >= 4))) {
        return { ...result, mode: 'explaining', reason: 'recitation-then-explanation', allowMatch: true, holdForExplanation: true,
          matchText: prefix.map(token => token.raw).join(' '), pending: null, explanationAnchor: null };
      }
    }
  }
  const anchor = previous.explanationAnchor;
  const newWholeQuote = anchor?.segmentKey === segmentKey && anchor.keys.length >= 8 &&
    anchor.keys.every((key, i) => query[i]?.key === key) &&
    quote.matchedWords >= 5 && quote.matchedWords <= query.length - anchor.keys.length &&
    quote.targetWords / quote.lineWords >= 0.8;
  // A cue within a canonical-only quotation is not explanatory framing.
  if (explanationCue >= 0 && explanationCue >= readingCue && coverage < 1 && !newWholeQuote) {
    return { ...result, mode: 'explaining', reason: 'explanation-cue', holdForExplanation: true, explanationAnchor: quote.matchedWords === 0
      ? { segmentKey, keys: query.map(token => token.key) } : anchor };
  }
  const minWords = previous.mode === 'explaining' ? 4 : 3;
  const longCanonicalRun = quote.matchedWords >= 8 && quote.matchedWords === Math.min(24, query.length);
  const clearQuote = (quote.matchedWords >= minWords && (pure || wholeSuffix || longCanonicalRun)) || (wholeShortLine && pure) || newWholeQuote;
  const adjacentFragment = previous.mode === 'reciting' && pure && quote.unique && quote.matchedWords >= 2 &&
    quote.groupId === String(current.groupId) && Math.abs(quote.lineIndex - current.lineIndex) <= 1;
  if (clearQuote || adjacentFragment) {
    return { ...result, mode: 'reciting', reason: previous.mode === 'explaining' ? 'recitation-resumed' : 'canonical-recitation',
      explanationAnchor: null, holdForExplanation: false, allowMatch: true, matchText: query.slice(-quote.matchedWords).map(token => token.raw).join(' ') };
  }
  if (query.length - quote.matchedWords >= 4) return { ...result, mode: 'explaining', reason: 'speech-outside-canonical-text', holdForExplanation: false,
    explanationAnchor: quote.matchedWords === 0 ? { segmentKey, keys: query.map(token => token.key) } : anchor };
  return { ...result, pending: pure && quote.matchedWords >= 2 && observation.final ? {
    segmentKey, scope: observation.scope, at: now, tokens: query,
  } : null, reason: previous.mode === 'explaining' ? 'waiting-for-clear-recitation' : 'insufficient-recitation-evidence' };
}
