import { SectionHeader } from '@/components/marketing/SectionHeader';

const steps = [
  { title: 'Create your shop', description: 'Register, add your business, and set up products and categories in minutes.' },
  { title: 'Activate subscription', description: 'Pay the monthly platform fee on Ordify with Modem Pay to unlock commerce and WhatsApp AI.' },
  { title: 'Connect WhatsApp', description: 'Link your WhatsApp Business number and let the AI assistant handle customer chats.' },
  { title: 'Sell & fulfil', description: 'Customers order in chat, pay on an Ordify checkout screen, and you manage inventory from the dashboard.' },
];

export function ProcessSection() {
  return (
    <section id="how-it-works" className="section-padding bg-white">
      <div className="container-marketing">
        <SectionHeader badge="How it works" title="A path from setup to sales" description="Get your WhatsApp shop live in four straightforward steps." />
        <div className="section-grid mx-auto mt-10 max-w-5xl md:mt-14">
          {steps.map((step, i) => (
            <div key={step.title} className="rounded-3xl border border-[var(--border)] bg-[var(--bg-light)] p-6">
              <span className="process-step__number">{i + 1}</span>
              <h3 className="process-step__title">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
