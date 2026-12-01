import NewsCard from './NewsCard.jsx';

export default function NewsGrid({ items, loading, error, filtering }) {
  if (loading) {
    return (
      <section className="grid" aria-busy="true">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton" />
        ))}
      </section>
    );
  }

  if (error) {
    return (
      <section className="grid">
        <div className="empty">Couldn't load news: {error}</div>
      </section>
    );
  }

  if (!items.length) {
    return (
      <section className="grid">
        <div className="empty">
          {filtering ? 'No headlines match your filter.' : 'No stories available right now.'}
        </div>
      </section>
    );
  }

  return (
    <section className="grid" aria-live="polite">
      {items.map((item, i) => (
        <NewsCard key={item.link} item={item} featured={i === 0 && !filtering && Boolean(item.image)} />
      ))}
    </section>
  );
}
