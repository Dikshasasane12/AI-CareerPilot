import { ArrowUpRight, CircleAlert } from "lucide-react";

export function Button({
  children,
  variant = "primary",
  className = "",
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      className={`button button-${variant} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action && <div className="page-heading-action">{action}</div>}
    </div>
  );
}

export function Panel({ title, description, action, children, className = "" }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <div className="panel-heading">
          <div>
            {title && <h2>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

const statusClassNames = {
  Applied: "status-applied",
  Screening: "status-shortlisted",
  Shortlisted: "status-shortlisted",
  Interview: "status-interview",
  Rejected: "status-rejected",
  Offer: "status-offered",
  Offered: "status-offered",
};

export function StatusBadge({ status }) {
  return <span className={`status-badge ${statusClassNames[status] || ""}`}>{status}</span>;
}

export function EmptyState({ title, description }) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon"><CircleAlert size={18} /></span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

export function SampleDataNote({ children = "Sample workspace data — connect the backend to use live account data." }) {
  return <p className="sample-note">{children}</p>;
}

export function LinkAction({ children }) {
  return <span className="link-action">{children}<ArrowUpRight size={15} /></span>;
}
