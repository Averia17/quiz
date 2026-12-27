import { useCallback, useEffect, useState } from 'react';

export async function liveRequest(action, data) {
  const response = await fetch(`/api/live/${action}`, {
    cache: 'no-store',
    ...(data && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

export function useRoom(view) {
  const [state, setState] = useState({ room: null, lastReview: null });
  const [connectionLost, setConnectionLost] = useState(false);
  const update = useCallback((incoming) => {
    setState((current) => {
      if (current.room?.bootId === incoming.bootId && current.room.revision > incoming.revision) return current;
      return {
        room: incoming,
        lastReview: incoming.submission?.outcome ? incoming : current.room?.id === incoming.id ? current.lastReview : null,
      };
    });
    setConnectionLost(false);
  }, []);

  useEffect(() => {
    if (!view) return;
    const stream = new EventSource(`/api/live/events?view=${view}`);
    stream.onmessage = (event) => update(JSON.parse(event.data));
    stream.onerror = () => setConnectionLost(true);
    return () => stream.close();
  }, [update, view]);

  return { ...state, update, connectionLost };
}
