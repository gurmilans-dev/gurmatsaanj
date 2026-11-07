// Match voice.controller's bounded transcript. Keep provenance bounded even
// when the continuous recognizer has accumulated an entire service.
export function voiceSearchText(text) {
  return String(text || '').trim().slice(-300).trim();
}

export function voiceSearchFilterKey(filters = {}) {
  return JSON.stringify(['source', 'writer', 'raag'].map((key) => String(filters?.[key] || '')));
}

export function voiceSearchQueryKey(text, filters = {}) {
  return JSON.stringify([voiceSearchText(text), voiceSearchFilterKey(filters)]);
}
