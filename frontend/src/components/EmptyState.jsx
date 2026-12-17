import { Icon } from './Icons';

export function EmptyState({ title = 'No records found', description, action }) {
  return (
    <div className="empty-state">
      <Icon name="products" size={32} />
      <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
        {title}
      </div>
      {description ? <p style={{ maxWidth: 420 }}>{description}</p> : null}
      {action ? <div style={{ marginTop: 8 }}>{action}</div> : null}
    </div>
  );
}
