/**
 * useShabadMatching - asks the backend for matching shabads based on the
 * current voice transcript. It runs on a short interval using the latest
 * transcript instead of debouncing, so continuous singing does not postpone
 * live suggestions until there is silence.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api';
import { recordEvent } from '../utils/sessionRecorder';
import { voiceSearchFilterKey, voiceSearchQueryKey, voiceSearchText } from '../utils/voiceSearchQuery';

const STICKY_TTL_MS = 6000;     // keep a missing suggestion visible this long
const ERROR_BACKOFF_MS = 1400;  // brief pause before retrying the same audio

export default function useShabadMatching(transcript, filters, {
  active = true, intervalMs = 450,
} = {}) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const reqIdRef = useRef(0);
  const latestRef = useRef({ transcript, filters, active });
  const inFlightRef = useRef(false);
  const lastQueryRef = useRef('');
  const errorBackoffUntilRef = useRef(0);
  const abortRef = useRef(null);
  const filterKey = voiceSearchFilterKey(filters);
  const queryKey = voiceSearchQueryKey(transcript, filters);

  // Keep the score attached to the query that produced it. A retained result
  // remains selectable, but is never relabeled as a current-phrase match.
  const stickyRef = useRef(new Map());

  const suggestions = useMemo(() => {
    if (String(transcript || '').trim().split(/\s+/).filter(Boolean).length < 2) return [];
    const now = Date.now();
    return entries
      .filter((entry) => entry.filterKey === filterKey)
      .map((entry) => ({
        ...entry.item,
        stale: entry.missing || entry.queryKey !== queryKey,
        lastSeen: entry.lastSeen,
      }))
      .filter((item) => !item.stale || now - item.lastSeen < STICKY_TTL_MS)
      .sort((a, b) => Number(a.stale) - Number(b.stale) || (b.confidence ?? 0) - (a.confidence ?? 0))
      .slice(0, 8)
      .map(({ lastSeen, ...item }) => item);
  }, [entries, filterKey, queryKey, transcript]);

  useEffect(() => {
    latestRef.current = { transcript, filters, active };
  }, [transcript, filters, active]);

  useEffect(() => {
    if (!active) {
      setLoading(false);
      return undefined;
    }

    let stopped = false;
    lastQueryRef.current = '';
    errorBackoffUntilRef.current = 0;

    const runMatch = async () => {
      if (stopped) return;

      const {
        transcript: latestTranscript,
        filters: latestFilters,
        active: latestActive,
      } = latestRef.current;
      if (!latestActive) return;

      const text = (latestTranscript || '').trim();
      const words = text.split(/\s+/).filter(Boolean);
      const currentKey = voiceSearchQueryKey(text, latestFilters);
      const currentFilters = voiceSearchFilterKey(latestFilters);
      const now = Date.now();
      let pruned = false;
      for (const [id, entry] of stickyRef.current) {
        const stale = entry.missing || entry.queryKey !== currentKey;
        if (entry.filterKey !== currentFilters || (stale && now - entry.lastSeen >= STICKY_TTL_MS)) {
          stickyRef.current.delete(id);
          pruned = true;
        }
      }
      if (pruned) setEntries([...stickyRef.current.values()]);
      // Backend's matchShabads requires >=2 tokens, so anything shorter just
      // wastes a round-trip that comes back empty (which manifested as the
      // "Matching…" loader spinning without ever producing suggestions).
      // Wait for two words before asking the backend at all.
      if (words.length < 2) {
        if (stickyRef.current.size) setEntries([]);
        stickyRef.current.clear();
        lastQueryRef.current = '';
        setLoading(false);
        return;
      }

      if (inFlightRef.current || Date.now() < errorBackoffUntilRef.current) return;
      if (currentKey === lastQueryRef.current) return;
      lastQueryRef.current = currentKey;

      const myId = ++reqIdRef.current;
      const requestId = recordEvent('discovery', () => ({ action: 'request', reason: 'search-page', tail: text.slice(-300) }))?.id || null;
      inFlightRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);

      try {
        const res = await api.suggestShabads(text, latestFilters, { signal: controller.signal });
        if (stopped || myId !== reqIdRef.current) return;
        if (String(latestRef.current.transcript || '').trim().split(/\s+/).filter(Boolean).length < 2) return;

        const fresh = Array.isArray(res.suggestions) ? res.suggestions : [];
        recordEvent('discovery', () => ({ action: 'results', reason: 'search-page', requestId,
          competitors: fresh.filter((item) => item?.shabadId != null).map((item) => ({ position: { shabadId: String(item.shabadId) }, confidence: item.confidence })) }));
        const receivedAt = Date.now();
        const sticky = stickyRef.current;
        const matchedTranscript = voiceSearchText(res.transcript ?? text);

        const seenIds = new Set();
        for (const s of fresh) {
          if (s?.shabadId == null) continue;
          const id = String(s.shabadId);
          seenIds.add(id);
          sticky.set(id, {
            item: { ...s, matchedTranscript },
            lastSeen: receivedAt,
            queryKey: currentKey,
            filterKey: currentFilters,
            missing: false,
          });
        }

        for (const [id, entry] of sticky) {
          if (seenIds.has(id)) continue;
          if (receivedAt - entry.lastSeen >= STICKY_TTL_MS) {
            sticky.delete(id);
          } else {
            entry.missing = true;
          }
        }

        setEntries([...sticky.values()]);
        setError(null);
        errorBackoffUntilRef.current = 0;
      } catch (err) {
        if (stopped || myId !== reqIdRef.current) return;
        recordEvent('discovery', { action: 'rejected', reason: 'search-page-error', requestId });
        // Do not permanently mark this transcript as handled. A single slow
        // BaniDB round should not make the mic appear dead until the user
        // sings more words.
        lastQueryRef.current = '';
        errorBackoffUntilRef.current = Date.now() + ERROR_BACKOFF_MS;
        setError(err?.response?.data?.error || err.message || 'Match failed');
      } finally {
        if (myId === reqIdRef.current) {
          setLoading(false);
          inFlightRef.current = false;
          abortRef.current = null;
        }
      }
    };

    runMatch();
    const interval = setInterval(runMatch, intervalMs);

    return () => {
      stopped = true;
      reqIdRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      inFlightRef.current = false;
      recordEvent('discovery', { action: 'invalidate', reason: 'search-page-stopped' });
      clearInterval(interval);
    };
  }, [active, intervalMs, filterKey]);

  return { suggestions, loading, error };
}
