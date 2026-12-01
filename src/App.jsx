import { useEffect, useMemo, useState } from 'react';
import Header from './components/Header.jsx';
import NewsGrid from './components/NewsGrid.jsx';
import { useNews } from './hooks/useNews.js';

function initialCategory() {
  return new URLSearchParams(window.location.search).get('category') || 'top';
}

export default function App() {
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState(initialCategory);
  const [query, setQuery] = useState('');
  const { items, loading, error, refresh } = useNews(category);

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then((cats) => {
        setCategories(cats);
        setCategory((c) => (cats.includes(c) ? c : 'top'));
      })
      .catch(() => setCategories(['top']));
  }, []);

  // Keep the URL in sync so a category can be bookmarked or shared
  useEffect(() => {
    const url = category === 'top' ? '/' : `/?category=${encodeURIComponent(category)}`;
    window.history.replaceState(null, '', url);
  }, [category]);

  const selectCategory = (c) => {
    setQuery('');
    setCategory(c);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => `${i.title} ${i.summary} ${i.source}`.toLowerCase().includes(q));
  }, [items, query]);

  return (
    <>
      <Header
        categories={categories}
        active={category}
        onSelect={selectCategory}
        onRefresh={refresh}
        refreshing={loading}
      />

      <main>
        <div className="toolbar">
          <input
            type="search"
            placeholder="Filter headlines…"
            aria-label="Filter headlines"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="status">{loading ? 'Loading…' : `${filtered.length} stories`}</span>
        </div>

        <NewsGrid items={filtered} loading={loading} error={error} filtering={Boolean(query.trim())} />
      </main>

      <footer>Headlines from public RSS feeds. Click any story to read it on the publisher's site.</footer>
    </>
  );
}
