const today = new Date().toLocaleDateString(undefined, {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

export default function Header({ categories, active, onSelect, onRefresh, refreshing }) {
  return (
    <header className="masthead">
      <div className="masthead-inner">
        <div>
          <h1>Top News</h1>
          <p className="dateline">{today}</p>
        </div>
        <button className="refresh" type="button" onClick={onRefresh} disabled={refreshing}>
          <span className={refreshing ? 'spin' : ''} aria-hidden="true">↻</span> Refresh
        </button>
      </div>

      <nav className="tabs" role="tablist" aria-label="Categories">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={c === active}
            onClick={() => onSelect(c)}
          >
            {c}
          </button>
        ))}
      </nav>
    </header>
  );
}
