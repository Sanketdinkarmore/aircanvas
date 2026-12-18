import { FolderOpen, Pencil, Plus, Trash2, X } from 'lucide-react';

function formatDate(timestamp) {
  if (!timestamp) return 'Unknown date';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export default function GalleryPanel({
  open,
  items,
  loading,
  currentId,
  onClose,
  onOpenArtwork,
  onNewArtwork,
  onRename,
  onDelete,
}) {
  if (!open) return null;

  return (
    <div className="gallery-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="gallery"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gallery-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="gallery-head">
          <div className="gallery-head-copy">
            <span className="gallery-head-icon" aria-hidden="true">
              <FolderOpen size={17} strokeWidth={1.9} />
            </span>
            <div>
              <h2 id="gallery-title" className="gallery-title">
                Gallery
              </h2>
              <p className="gallery-subtitle">
                Saved artworks stay in this browser. Open, rename or delete them here.
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="Close Gallery" onClick={onClose}>
            <X size={17} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="gallery-body">
          {loading ? (
            <p className="gallery-empty-text">Loading saved artworks…</p>
          ) : items.length === 0 ? (
            <div className="gallery-empty">
              <span className="gallery-empty-icon" aria-hidden="true">
                <FolderOpen size={22} strokeWidth={1.8} />
              </span>
              <p className="gallery-empty-title">No saved artworks yet</p>
              <p className="gallery-empty-text">
                Draw on the canvas and press Save. Your work stays in this browser, so you do not
                need to download it.
              </p>
            </div>
          ) : (
            <div className="gallery-grid">
              {items.map((item) => {
                const isCurrent = item.id === currentId;
                const strokeCount = item.strokes?.length ?? 0;
                return (
                  <article key={item.id} className={`gallery-card ${isCurrent ? 'is-current' : ''}`}>
                    <button
                      type="button"
                      className="gallery-thumb"
                      onClick={() => onOpenArtwork(item.id)}
                      aria-label={`Open ${item.name}`}
                    >
                      {item.thumbnail ? (
                        <img src={item.thumbnail} alt="" />
                      ) : (
                        <span className="gallery-thumb-placeholder" aria-hidden="true">
                          <FolderOpen size={22} strokeWidth={1.7} />
                        </span>
                      )}
                    </button>
                    <div className="gallery-card-body">
                      <div className="gallery-card-title-row">
                        <h3 className="gallery-card-name" title={item.name}>
                          {item.name}
                        </h3>
                        {isCurrent && <span className="gallery-badge">Open</span>}
                      </div>
                      <p className="gallery-card-meta">
                        {strokeCount} {strokeCount === 1 ? 'stroke' : 'strokes'} ·{' '}
                        {formatDate(item.updatedAt)}
                      </p>
                      <div className="gallery-card-actions">
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => onOpenArtwork(item.id)}
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Rename ${item.name}`}
                          title="Rename"
                          onClick={() => onRename(item)}
                        >
                          <Pencil size={14} strokeWidth={1.9} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger"
                          aria-label={`Delete ${item.name}`}
                          title="Delete"
                          onClick={() => onDelete(item)}
                        >
                          <Trash2 size={14} strokeWidth={1.9} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div className="gallery-foot">
          <button type="button" className="mini-btn" onClick={onNewArtwork}>
            <Plus size={14} strokeWidth={2} aria-hidden="true" />
            New canvas
          </button>
          <span className="gallery-foot-note">Saved in this browser only.</span>
        </div>
      </div>
    </div>
  );
}
