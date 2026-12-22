import { CtaSection } from '@/components/marketing/CtaSection';
import { Footer } from '@/components/marketing/Footer';
import { Hero } from '@/components/marketing/Hero';
import { MarketingPricing } from '@/components/marketing/MarketingPricing';
import { Navbar } from '@/components/marketing/Navbar';
import { ProcessSection } from '@/components/marketing/ProcessSection';
import { RevealObserver } from '@/components/marketing/RevealObserver';
import { WhatItDoes } from '@/components/marketing/WhatItDoes';

export default function HomePage() {
  return (
    <div className="mk">
      <RevealObserver />
      <Navbar />
      <main>
        <Hero />
        <WhatItDoes />
        <ProcessSection />
        <MarketingPricing />
        <CtaSection />
      </main>
      <Footer />
    </div>
  );
}
