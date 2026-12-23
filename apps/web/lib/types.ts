export type BillingInterval = 'MONTHLY' | 'ANNUAL';

export type SubscriptionSummary = {
  status: string;
  planTier: 'STARTER' | 'BUSINESS' | 'ENTERPRISE';
  billingInterval: BillingInterval | null;
  amountCents: number;
  currency: string;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  active: boolean;
  onTrial: boolean;
  checkoutRequired: boolean;
};

export type Business = {
  id: string;
  name: string;
  slug: string;
  category: string;
  /** At least one is true; a shop can do both. */
  sellsProducts: boolean;
  offersServices: boolean;
  whatsappPhoneNumberId: string | null;
  /** Formatted for display, e.g. "+220 765 4321". */
  whatsappPhoneNumber: string | null;
  whatsappStatus: WhatsAppConnectionStatus;
  profile: BusinessProfile;
  createdAt: string;
  updatedAt: string;
  subscription: SubscriptionSummary | null;
};

export type AcceptedPayment =
  | 'PAYMENT_LINK'
  | 'CASH_ON_DELIVERY'
  | 'MOBILE_MONEY'
  | 'BANK_TRANSFER';

export type ShopLanguage =
  | 'ENGLISH'
  | 'WOLOF'
  | 'MANDINKA'
  | 'FULA'
  | 'JOLA'
  | 'SERAHULE'
  | 'FRENCH'
  | 'ARABIC';

export type BusinessFaq = { question: string; answer: string };

/** What the owner tells the AI assistant about the shop. */
export type BusinessProfile = {
  description: string | null;
  address: string | null;
  landmark: string | null;
  deliveryInfo: string | null;
  acceptedPayments: AcceptedPayment[];
  policies: string | null;
  languages: ShopLanguage[];
  faqs: BusinessFaq[];
};

export type Service = {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  currency: string;
  durationMinutes: number;
  active: boolean;
  availableAtHome: boolean;
};

export type HomeServiceArea = { area: string; feeCents: number };

export type BookingSettings = {
  capacity: number;
  /** Bookings are only confirmed once paid in full. */
  requiresPayment: boolean;
  homeService: {
    enabled: boolean;
    travelMinutes: number;
    areas: HomeServiceArea[];
  };
  hours: Array<{
    weekday: number;
    name: string;
    open: boolean;
    opensAt: string | null;
    closesAt: string | null;
  }>;
};

export type BookingRow = {
  id: string;
  startsAt: string;
  endsAt: string;
  /** PENDING_PAYMENT: time held until the customer pays in full. */
  status: 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED';
  priceCents: number;
  currency: string;
  note: string | null;
  atHome: boolean;
  homeArea: string | null;
  homeAddress: string | null;
  homeFeeCents: number;
  /** Google Maps link to the customer's shared location, for home visits. */
  mapUrl: string | null;
  /** Who ended it, when cancelled. */
  cancelReason?: 'CUSTOMER' | 'SHOP' | 'UNPAID' | null;
  service: { id: string; name: string };
  customer: { id: string; name: string | null; phone: string };
};

export type ConversationStatus ='ACTIVE' | 'HANDED_OFF' | 'CLOSED';
export type MessageSender = 'customer' | 'ai' | 'staff' | 'system';

export type ConversationSummary = {
  id: string;
  status: ConversationStatus;
  customer: { id: string; name: string | null; phone: string };
  lastMessage: {
    body: string | null;
    direction: 'INBOUND' | 'OUTBOUND';
    sender: MessageSender;
    createdAt: string;
  } | null;
  lastActivityAt: string;
};

export type ConversationThread = {
  id: string;
  status: ConversationStatus;
  customer: { id: string; name: string | null; phone: string };
  canReply: boolean;
  messages: Array<{
    id: string;
    direction: 'INBOUND' | 'OUTBOUND';
    sender: MessageSender;
    type: 'TEXT' | 'LOCATION' | 'INTERACTIVE' | 'UNKNOWN';
    body: string | null;
    createdAt: string;
  }>;
};

export type WhatsAppConnectionStatus ='NOT_STARTED' | 'CODE_SENT' | 'CONNECTED';

export type WhatsAppConnection = {
  countryCode: string | null;
  /** Digits including the country code, e.g. "2207654321". */
  phoneNumber: string | null;
  formattedPhoneNumber: string | null;
  displayName: string | null;
  status: WhatsAppConnectionStatus;
  phoneNumberId: string | null;
  connectedAt: string | null;
  /** Meta display-name review status, e.g. PENDING_REVIEW or APPROVED. */
  nameStatus?: string;
  /** A provider's WhatsApp sandbox, for testing without our own Meta app. */
  sandbox: {
    available: boolean;
    inUse: boolean;
    provider: 'vonage' | 'twilio' | null;
    /** The sandbox number, e.g. +14157386102. */
    number: string | null;
  };
};

export type UserMe = {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  platformRole: string;
  createdAt: string;
  memberships?: { businessId: string; role: string }[];
};

export type Product = {
  id: string;
  name: string;
  description: string | null;
  sku: string | null;
  /** First price: what customers see. */
  priceCents: number;
  /** Last price: lowest accepted when bargaining. Null = fixed price. */
  minPriceCents: number | null;
  currency: string;
  imageUrl: string | null;
  active: boolean;
  categoryId: string | null;
  minStock: number;
  createdAt: string;
  updatedAt: string;
  inventory?: { available: number; reserved: number; sold: number };
};

export type ProductListResponse = {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  summary: {
    activeCount: number;
    stockTotal: number;
    soldTotal: number;
    lowStockCount: number;
  };
};

export type Category = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type InventorySnapshot = {
  productId: string;
  available: number;
  reserved: number;
  sold: number;
  minStock: number;
};

export type ApiErrorBody = {
  code?: string;
  message?: string | string[];
  statusCode?: number;
};
