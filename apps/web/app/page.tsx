import { CtaSection } from '@/components/marketing/CtaSection';
import { FeatureCard } from '@/components/marketing/FeatureCard';
import { Footer } from '@/components/marketing/Footer';
import { Hero } from '@/components/marketing/Hero';
import { Navbar } from '@/components/marketing/Navbar';
import { PricingPlans } from '@/components/marketing/PricingPlans';
import { ProcessSection } from '@/components/marketing/ProcessSection';
import { SectionHeader } from '@/components/marketing/SectionHeader';
import type { FeatureIconName } from '@/components/icons/FeatureIcon';

const features: { title: string; description: string; icon: FeatureIconName }[] = [
  {
    title: 'WhatsApp AI assistant',
    description:
      'Customers search products, manage carts, and checkout through natural conversation — no app download required.',
    icon: 'chat',
  },
  {
    title: 'Catalog & inventory',
    description:
      'Create products and categories, track available, reserved, and sold stock in real time from your dashboard.',
    icon: 'package',
  },
  {
    title: 'Wave payments',
    description:
      'Send secure checkout links and confirm payment automatically via webhook with inventory kept in sync.',
    icon: 'payment',
  },
  {
    title: 'Business dashboard',
    description:
      'Owners and staff manage operations from a clean, focused web interface built for daily use.',
    icon: 'dashboard',
  },
];

export default function HomePage() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <section id="features" className="section-padding">
          <div className="container-marketing">
            <SectionHeader
              badge="Features"
              title="Built around your shop"
              description="Everything you need to run a modern WhatsApp-first business — tailored to how you sell."
            />
            <div className="section-grid mt-10 md:mt-14">
              {features.map((feature) => (
                <FeatureCard key={feature.title} {...feature} />
              ))}
            </div>
          </div>
        </section>
        <ProcessSection />
        <section id="pricing" className="pricing-section bg-white">
          <div className="container-marketing">
            <SectionHeader
              badge="Pricing"
              title="Choose your plan"
              description="Start free for 7 days, then subscribe to Business when you are ready."
            />
            <PricingPlans mode="marketing" />
          </div>
        </section>
        <CtaSection />
      </main>
      <Footer />
    </>
  );
}
