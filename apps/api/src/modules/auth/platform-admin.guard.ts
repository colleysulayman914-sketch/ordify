import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { PlatformRole } from '../../generated/prisma/client';
import type { AuthUser } from './current-user.decorator';

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user: AuthUser }>();
    if (request.user.platformRole !== PlatformRole.SUPER_ADMIN) {
      throw new ForbiddenException('Platform admin access required.');
    }
    return true;
  }
}
