export const dashboardLinks = [
  { href: '', label: 'Overview', icon: 'overview' },
  { href: '/products', label: 'Products', icon: 'products' },
  { href: '/categories', label: 'Categories', icon: 'categories' },
  { href: '/inventory', label: 'Inventory', icon: 'inventory' },
  { href: '/whatsapp', label: 'WhatsApp', icon: 'whatsapp' },
  { href: '/subscription', label: 'Subscription', icon: 'subscription' },
] as const;

export type DashboardIcon = (typeof dashboardLinks)[number]['icon'];
