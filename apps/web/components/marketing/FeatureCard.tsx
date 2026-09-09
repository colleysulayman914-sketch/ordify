import { FeatureIcon, type FeatureIconName } from '@/components/icons/FeatureIcon';

type FeatureCardProps = {
  title: string;
  description: string;
  icon: FeatureIconName;
};

export function FeatureCard({ title, description, icon }: FeatureCardProps) {
  return (
    <article className="feature-card h-full">
      <div className="feature-card__icon">
        <FeatureIcon name={icon} />
      </div>
      <h3 className="feature-card__title">{title}</h3>
      <p className="feature-card__text">{description}</p>
    </article>
  );
}
