import { Button } from '@/components/ui/Button';

export function Hero() {
  return (
    <section
      className="hero-section relative overflow-hidden text-center"
      style={{ background: 'var(--hero-gradient)' }}
    >
      <div className="container-marketing relative z-10">
        <div className="relative mx-auto max-w-[900px]">
          <h1 className="hero-title">
            Sell on WhatsApp with AI built around your business
            <span className="dot dot--title" />
          </h1>
          <p className="hero-subtitle">
            From product catalog to Wave checkout, give your customers a full shopping experience in chat while you manage everything from one elegant dashboard.
          </p>
          <div className="hero-actions">
            <Button href="/register">Start your shop</Button>
            <Button href="#features" variant="outline">See features</Button>
          </div>
        </div>
      </div>
    </section>
  );
}
