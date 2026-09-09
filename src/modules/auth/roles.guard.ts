import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PlatformRole, type BusinessRole } from '../../generated/prisma/client';
import { PrismaService } from '../../common/prisma';
import type { AuthUser } from './current-user.decorator';
import { ROLES_KEY } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<BusinessRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (required === undefined || required.length === 0) {
      throw new ForbiddenException('Role metadata is required for this route.');
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user: AuthUser }>();
    const user = request.user;

    if (user.platformRole === PlatformRole.SUPER_ADMIN) {
      return true;
    }

    const businessId =
      (request.params['businessId'] as string | undefined) ??
      (request.body as { businessId?: string } | undefined)?.businessId;

    if (businessId === undefined) {
      throw new ForbiddenException('Business context is required.');
    }

    const membership = await this.prisma.businessMember.findUnique({
      where: {
        businessId_userId: { businessId, userId: user.userId },
      },
    });

    if (membership === null || !required.includes(membership.role)) {
      throw new ForbiddenException('Insufficient role for this business.');
    }

    return true;
  }
}
