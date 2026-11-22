export const dashboardLinks = [
  { href: '', label: 'Overview', icon: 'overview' },
  { href: '/profile', label: 'Shop profile', icon: 'profile' },
  { href: '/inbox', label: 'Inbox', icon: 'inbox' },
  { href: '/products', label: 'Products', icon: 'products' },
  { href: '/categories', label: 'Categories', icon: 'categories' },
  { href: '/inventory', label: 'Inventory', icon: 'inventory' },
  // Shown only to service businesses (barbers, salons, tailors...).
  { href: '/services', label: 'Services', icon: 'services', servicesOnly: true },
  { href: '/bookings', label: 'Bookings', icon: 'bookings', servicesOnly: true },
  { href: '/whatsapp', label: 'WhatsApp', icon: 'whatsapp' },
  { href: '/subscription', label: 'Subscription', icon: 'subscription' },
] as const;

export type DashboardIcon = (typeof dashboardLinks)[number]['icon'];

export function linksFor(serviceBusiness: boolean) {
  return dashboardLinks.filter(
    (link) => serviceBusiness || !('servicesOnly' in link && link.servicesOnly),
  );
}
