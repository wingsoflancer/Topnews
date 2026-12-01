import { useCallback, useEffect, useState } from 'react';

export function useNews(category) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetch(`/api/news?category=${encodeURIComponent(category)}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Server responded ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setItems(data.items);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return; // category changed mid-request
        setError(err.message);
        setItems([]);
        setLoading(false);
      });

    return () => controller.abort();
  }, [category, reloadKey]);

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  return { items, loading, error, refresh };
}
