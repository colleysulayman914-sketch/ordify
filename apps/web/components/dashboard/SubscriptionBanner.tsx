import Link from 'next/link';
import type { SubscriptionSummary } from '@/lib/types';

function trialDaysLeft(trialEndsAt: string | null): number | null {
  if (trialEndsAt === null) return null;
  const ms = new Date(trialEndsAt).getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

export function SubscriptionBanner({
  businessId,
  subscription,
}: {
  businessId: string;
  subscription: SubscriptionSummary | null;
}) {
  if (subscription?.active && !subscription.onTrial) return null;

  const daysLeft = trialDaysLeft(subscription?.trialEndsAt ?? null);
  const onTrial = subscription?.onTrial === true;

  return (
    <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {onTrial && daysLeft !== null && daysLeft > 0 ? (
        <>
          Free trial: {daysLeft} day{daysLeft === 1 ? '' : 's'} remaining.{' '}
          <Link
            href={`/businesses/${businessId}/subscription`}
            className="font-semibold underline"
          >
            Upgrade to Business
          </Link>
        </>
      ) : (
        <>
          Your trial has ended.{' '}
          <Link
            href={`/businesses/${businessId}/subscription`}
            className="font-semibold underline"
          >
            Subscribe to Business (999 GMD/mo)
          </Link>
        </>
      )}
    </div>
  );
}
