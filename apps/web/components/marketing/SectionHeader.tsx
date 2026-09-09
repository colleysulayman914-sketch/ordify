type SectionHeaderProps = {
  badge: string;
  title: string;
  description?: string;
};

export function SectionHeader({ badge, title, description }: SectionHeaderProps) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <span className="badge">{badge}</span>
      <h2 className="section-title">{title}<span className="dot dot--title" /></h2>
      {description && <p className="mt-4 text-base leading-relaxed text-[var(--text-muted)] md:text-lg">{description}</p>}
    </div>
  );
}
