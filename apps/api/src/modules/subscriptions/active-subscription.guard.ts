import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { PlatformRole } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/current-user.decorator';
import { SubscriptionsService } from './subscriptions.service';

@Injectable()
export class ActiveSubscriptionGuard implements CanActivate {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user: AuthUser }>();
    const user = request.user;

    if (user.platformRole === PlatformRole.SUPER_ADMIN) {
      return true;
    }

    const businessId = request.params['businessId'] as string | undefined;
    if (businessId === undefined) {
      throw new ForbiddenException('Business context is required.');
    }

    const active = await this.subscriptions.isActive(businessId);
    if (!active) {
      throw new ForbiddenException({
        code: 'SUBSCRIPTION_REQUIRED',
        message:
          'An active platform subscription is required. Subscribe to the Business plan to access commerce features.',
      });
    }

    return true;
  }
}
