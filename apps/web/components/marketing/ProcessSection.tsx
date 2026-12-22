import { Scribble } from '@/components/marketing/Scribble';

/** Setup is a real sequence, so these steps are numbered. */
const steps = [
  {
    title: 'Create your shop',
    text: 'Register, name your shop and pick what you sell, from groceries to haircuts.',
  },
  {
    title: 'Connect your WhatsApp number',
    text: 'Enter the number customers will message. We text it a 6-digit code to confirm it is yours.',
  },
  {
    title: 'Add what you sell',
    text: 'Products with prices and stock, or services with prices, durations and opening hours.',
  },
  {
    title: 'Share your number',
    text: 'Put it on your sign, your status and your bags. Ordify takes the chats from there.',
  },
];

export function ProcessSection() {
  return (
    <section id="setup" className="mk-section" aria-labelledby="setup-title">
      <div className="mk-wrap">
        <div className="mk-setup mk-tint--chat">
          <h2 id="setup-title" className="mk-h2 mk-h2--center" data-reveal>
            Open for business <Scribble>in an afternoon</Scribble>.
          </h2>
          <ol className="mk-steps">
            {steps.map((step, i) => (
              <li
                key={step.title}
                className="mk-step"
                data-reveal
                style={{ transitionDelay: `${i * 90}ms` }}
              >
                <span className="mk-step__n" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className="mk-step__title">{step.title}</h3>
                <p className="mk-step__text">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
