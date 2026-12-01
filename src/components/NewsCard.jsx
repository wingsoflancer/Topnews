import { useState } from 'react';

function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function hostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export default function NewsCard({ item, featured }) {
  const [imgFailed, setImgFailed] = useState(false);
  const host = hostname(item.link);

  return (
    <a
      className={`card${featured ? ' featured' : ''}`}
      href={item.link}
      target="_blank"
      rel="noopener noreferrer"
      title={`Open on ${host}`}
    >
      {item.image && !imgFailed && (
        <img
          src={item.image}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      )}
      <div className="card-body">
        <div className="meta">
          <span className="source">{item.source}</span>
          <span>{timeAgo(item.date)}</span>
        </div>
        <h2>{item.title}</h2>
        {item.summary && <p>{item.summary}</p>}
        <span className="visit">Read on {host} ↗</span>
      </div>
    </a>
  );
}
