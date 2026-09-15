import Link from 'next/link';

export function PageHeader({
  title,
  crumbs,
  action,
}: {
  title: string;
  crumbs?: { label: string; href?: string }[];
  action?: React.ReactNode;
}) {
  return (
    <div className="admin-page-head">
      <div className="admin-page-head__inner">
        <div>
          <h1 className="admin-page-head__title">{title}</h1>
          {crumbs !== undefined && crumbs.length > 0 && (
            <nav className="admin-breadcrumb" aria-label="Breadcrumb">
              {crumbs.map((crumb, index) => (
                <span key={`${crumb.label}-${index}`} className="admin-breadcrumb__item">
                  {index > 0 && <span className="admin-breadcrumb__sep">&gt;</span>}
                  {crumb.href !== undefined ? (
                    <Link href={crumb.href}>{crumb.label}</Link>
                  ) : (
                    <span>{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>
          )}
        </div>
        {action !== undefined && <div className="admin-page-head__action">{action}</div>}
      </div>
    </div>
  );
}
