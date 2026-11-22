import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  PrismaClient,
  BusinessRole,
  PlatformRole,
  SubscriptionPlanTier,
  SubscriptionStatus,
  WhatsAppConnectionStatus,
} from '../src/generated/prisma/client';
import { hashPassword } from '../src/modules/auth/password';
import { newId } from '../src/common/ids';

/**
 * Local seed — platform SUPER_ADMIN + one demo owner/business.
 *
 * Credentials from env (see .env.example); defaults are local fixtures only.
 */

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com';
const OWNER_EMAIL = process.env.SEED_OWNER_EMAIL ?? 'owner@example.com';
const SEED_BUSINESS_SLUG = process.env.SEED_BUSINESS_SLUG ?? 'seed-shop';
const SEED_BUSINESS_NAME = process.env.SEED_BUSINESS_NAME ?? 'Seed Shop';

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run seed in production.');
  }

  const connectionString = process.env.DATABASE_URL;
  if (connectionString === undefined || connectionString.length === 0) {
    throw new Error('DATABASE_URL is required for seeding.');
  }

  const seedPassword = process.env.SEED_PASSWORD ?? 'password123';
  const schema =
    new URL(connectionString).searchParams.get('schema') ?? 'public';
  const prisma = new PrismaClient({
    adapter: new PrismaPg(
      {
        connectionString,
        // Same rule as PrismaService: only for a non-default schema, because
        // pooled connections (e.g. Neon's) reject this startup parameter.
        ...(schema !== 'public'
          ? { options: `-c search_path="${schema}"` }
          : {}),
      },
      { schema },
    ),
  });

  try {
    const passwordHash = await hashPassword(seedPassword);

    const admin = await prisma.user.upsert({
      where: { email: ADMIN_EMAIL },
      create: {
        id: newId(),
        email: ADMIN_EMAIL,
        name: 'Platform Admin',
        passwordHash,
        platformRole: PlatformRole.SUPER_ADMIN,
      },
      update: {
        passwordHash,
        name: 'Platform Admin',
        platformRole: PlatformRole.SUPER_ADMIN,
      },
    });

    const owner = await prisma.user.upsert({
      where: { email: OWNER_EMAIL },
      create: {
        id: newId(),
        email: OWNER_EMAIL,
        name: 'Seed Owner',
        passwordHash,
        platformRole: PlatformRole.USER,
      },
      update: {
        passwordHash,
        name: 'Seed Owner',
        platformRole: PlatformRole.USER,
      },
    });

    let business = await prisma.business.findUnique({
      where: { slug: SEED_BUSINESS_SLUG },
    });
    const seedPhoneNumberId = process.env.SEED_WHATSAPP_PHONE_NUMBER_ID;
    if (business === null) {
      business = await prisma.business.create({
        data: {
          id: newId(),
          name: SEED_BUSINESS_NAME,
          slug: SEED_BUSINESS_SLUG,
          ...(seedPhoneNumberId !== undefined && seedPhoneNumberId.length > 0
            ? {
                whatsappPhoneNumberId: seedPhoneNumberId,
                whatsappStatus: WhatsAppConnectionStatus.CONNECTED,
                whatsappConnectedAt: new Date(),
              }
            : {}),
        },
      });
    } else if (
      seedPhoneNumberId !== undefined &&
      seedPhoneNumberId.length > 0
    ) {
      business = await prisma.business.update({
        where: { id: business.id },
        data: {
          whatsappPhoneNumberId: seedPhoneNumberId,
          whatsappStatus: WhatsAppConnectionStatus.CONNECTED,
          whatsappConnectedAt: business.whatsappConnectedAt ?? new Date(),
        },
      });
    }

    await prisma.businessMember.upsert({
      where: {
        businessId_userId: { businessId: business.id, userId: owner.id },
      },
      create: {
        id: newId(),
        businessId: business.id,
        userId: owner.id,
        role: BusinessRole.OWNER,
      },
      update: { role: BusinessRole.OWNER },
    });

    const trialDays = Number(process.env.SUBSCRIPTION_TRIAL_DAYS ?? 7);
    const currency = process.env.SUBSCRIPTION_CURRENCY ?? 'GMD';
    const now = new Date();
    const trialEndsAt = new Date(
      now.getTime() + trialDays * 24 * 60 * 60 * 1000,
    );

    await prisma.businessSubscription.upsert({
      where: { businessId: business.id },
      create: {
        id: newId(),
        businessId: business.id,
        status: SubscriptionStatus.TRIALING,
        planTier: SubscriptionPlanTier.STARTER,
        amountCents: 0,
        currency,
        trialEndsAt,
        currentPeriodStart: now,
        currentPeriodEnd: trialEndsAt,
      },
      update: {
        status: SubscriptionStatus.TRIALING,
        planTier: SubscriptionPlanTier.STARTER,
        amountCents: 0,
        currency,
        trialEndsAt,
        currentPeriodStart: now,
        currentPeriodEnd: trialEndsAt,
      },
    });

    console.log(`Seeded SUPER_ADMIN ${ADMIN_EMAIL} (${admin.id})`);
    console.log(`Seeded owner ${OWNER_EMAIL}`);
    console.log(`Seeded business ${business.slug} (${business.id})`);
    console.log(
      `Seeded trial subscription through ${trialEndsAt.toISOString()}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
