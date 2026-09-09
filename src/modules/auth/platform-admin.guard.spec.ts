import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { PlatformRole } from '../../generated/prisma/client';
import { PlatformAdminGuard } from './platform-admin.guard';

describe('PlatformAdminGuard', () => {
  const guard = new PlatformAdminGuard();

  function contextFor(platformRole: PlatformRole): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          user: {
            userId: 'user-1',
            email: 'a@b.c',
            platformRole,
          },
        }),
      }),
    } as unknown as ExecutionContext;
  }

  it('allows SUPER_ADMIN', () => {
    expect(guard.canActivate(contextFor(PlatformRole.SUPER_ADMIN))).toBe(true);
  });

  it('rejects regular users', () => {
    expect(() => guard.canActivate(contextFor(PlatformRole.USER))).toThrow(
      ForbiddenException,
    );
  });
});
