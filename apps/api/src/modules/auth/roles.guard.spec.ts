import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BusinessRole, PlatformRole } from '../../generated/prisma/client';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from './roles.decorator';

describe('RolesGuard', () => {
  const prisma = {
    businessMember: {
      findUnique: jest.fn(),
    },
  };

  const reflector = {
    getAllAndOverride: jest.fn(),
  };

  const guard = new RolesGuard(
    reflector as unknown as Reflector,
    prisma as never,
  );

  function contextFor(roleSetup: {
    required?: BusinessRole[];
    businessId?: string;
    userId?: string;
    platformRole?: PlatformRole;
  }): ExecutionContext {
    reflector.getAllAndOverride.mockReturnValue(roleSetup.required);
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: {
            userId: roleSetup.userId ?? 'user-1',
            email: 'a@b.c',
            platformRole: roleSetup.platformRole ?? PlatformRole.USER,
          },
          params: { businessId: roleSetup.businessId ?? 'biz-1' },
          body: {},
        }),
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects when no roles metadata is set', async () => {
    await expect(guard.canActivate(contextFor({}))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows SUPER_ADMIN without business membership', async () => {
    await expect(
      guard.canActivate(
        contextFor({
          required: [BusinessRole.OWNER],
          platformRole: PlatformRole.SUPER_ADMIN,
        }),
      ),
    ).resolves.toBe(true);
    expect(prisma.businessMember.findUnique).not.toHaveBeenCalled();
  });

  it('rejects STAFF on OWNER-only routes', async () => {
    prisma.businessMember.findUnique.mockResolvedValue({
      role: BusinessRole.STAFF,
    });

    await expect(
      guard.canActivate(
        contextFor({
          required: [BusinessRole.OWNER],
          businessId: 'biz-1',
          userId: 'user-1',
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, [
      expect.anything(),
      expect.anything(),
    ]);
  });

  it('allows OWNER on OWNER-only routes', async () => {
    prisma.businessMember.findUnique.mockResolvedValue({
      role: BusinessRole.OWNER,
    });

    await expect(
      guard.canActivate(
        contextFor({
          required: [BusinessRole.OWNER],
        }),
      ),
    ).resolves.toBe(true);
  });
});
