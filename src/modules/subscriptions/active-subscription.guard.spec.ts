import { ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PlatformRole } from '../../generated/prisma/client';
import { ActiveSubscriptionGuard } from './active-subscription.guard';
import { SubscriptionsService } from './subscriptions.service';

describe('ActiveSubscriptionGuard', () => {
  const subscriptions = { isActive: jest.fn() };
  let guard: ActiveSubscriptionGuard;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        ActiveSubscriptionGuard,
        { provide: SubscriptionsService, useValue: subscriptions },
      ],
    }).compile();
    guard = module.get(ActiveSubscriptionGuard);
  });

  it('allows super admin without active subscription', async () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          user: { userId: 'u1', platformRole: PlatformRole.SUPER_ADMIN },
          params: { businessId: 'biz-1' },
        }),
      }),
      getHandler: () => undefined,
      getClass: () => undefined,
    };

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(subscriptions.isActive).not.toHaveBeenCalled();
  });

  it('blocks when subscription is inactive', async () => {
    subscriptions.isActive.mockResolvedValue(false);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          user: { userId: 'u1', platformRole: PlatformRole.USER },
          params: { businessId: 'biz-1' },
        }),
      }),
      getHandler: () => undefined,
      getClass: () => undefined,
    };

    await expect(guard.canActivate(context as never)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
