import { Button } from '@/components/ui/Button';

export function CtaSection() {
  return (
    <section className="section-padding">
      <div className="container-marketing">
        <div className="cta-band">
          <h2 className="cta-band__title">
            Ready to sell on WhatsApp?<span className="dot dot--title" />
          </h2>
          <p className="cta-band__text">
            Create your account, set up your shop, and start accepting orders through conversational AI today.
          </p>
          <div className="cta-band__actions">
            <Button href="/register">Get started</Button>
            <Button href="/login" variant="outline" className="!border-white !text-white hover:!bg-white hover:!text-[var(--text-dark)]">Sign in</Button>
          </div>
        </div>
      </div>
    </section>
  );
}
