import { Icon } from './Icons';

export function StatCard({ label, value, hint, icon, tone = 'blue' }) {
  return (
    <div className="stat-card">
      <div>
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {hint ? <div className="stat-hint">{hint}</div> : null}
      </div>
      <div className={`stat-icon ${tone}`}>
        <Icon name={icon} size={20} />
      </div>
    </div>
  );
}
