export const dashboardLinks = [
  { href: '', label: 'Overview', icon: 'overview' },
  { href: '/profile', label: 'Shop profile', icon: 'profile' },
  { href: '/inbox', label: 'Inbox', icon: 'inbox' },
  { href: '/products', label: 'Products', icon: 'products', needs: 'products' },
  { href: '/categories', label: 'Categories', icon: 'categories', needs: 'products' },
  { href: '/inventory', label: 'Inventory', icon: 'inventory', needs: 'products' },
  { href: '/services', label: 'Services', icon: 'services', needs: 'services' },
  { href: '/bookings', label: 'Bookings', icon: 'bookings', needs: 'services' },
  { href: '/whatsapp', label: 'WhatsApp', icon: 'whatsapp' },
  { href: '/subscription', label: 'Subscription', icon: 'subscription' },
] as const;

export type DashboardIcon = (typeof dashboardLinks)[number]['icon'];

export type ShopOffering = { sellsProducts: boolean; offersServices: boolean };

/** The menu for what the shop offers: products, services or both. */
export function linksFor(offering: ShopOffering) {
  return dashboardLinks.filter((link) => {
    if (!('needs' in link)) return true;
    return link.needs === 'products'
      ? offering.sellsProducts
      : offering.offersServices;
  });
}
