export default function SummaryCard({
  title,
  value,
  subtitle,
  icon: Icon,
  variant = 'blue',
  trend,
}) {
  return (
    <article className={`summary-card summary-card--${variant}`}>
      <div className="summary-card-top">
        <div>
          <p className="summary-card-title">{title}</p>
          <h3 className="summary-card-value">{value}</h3>
        </div>
        <div className={`summary-card-icon summary-card-icon--${variant}`}>
          <Icon size={22} strokeWidth={2.1} />
        </div>
      </div>

      <div className="summary-card-bottom">
        {trend && <span className="summary-card-trend">{trend}</span>}
        <span className="summary-card-subtitle">{subtitle}</span>
      </div>
    </article>
  );
}
