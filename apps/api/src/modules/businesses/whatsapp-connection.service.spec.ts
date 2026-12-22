import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  Prisma,
  WhatsAppConnectionStatus,
  type Business,
} from '../../generated/prisma/client';
import type { PrismaService } from '../../common/prisma';
import type { TwilioWhatsAppClient } from '../whatsapp/twilio.client';
import type { VonageWhatsAppClient } from '../whatsapp/vonage.client';
import type { WhatsAppOnboardingClient } from '../whatsapp/whatsapp-onboarding.client';
import { WhatsAppConnectionService } from './whatsapp-connection.service';

function makeBusiness(overrides: Partial<Business> = {}): Business {
  return {
    id: 'b1',
    name: 'Fatou Shop',
    slug: 'fatou-shop',
    whatsappPhoneNumberId: null,
    whatsappCountryCode: '220',
    whatsappPhoneNumber: '2207654321',
    whatsappStatus: WhatsAppConnectionStatus.NOT_STARTED,
    whatsappDisplayName: null,
    whatsappConnectedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as Business;
}

function setup(
  initial: Business,
  sandboxId: string | null = null,
  vonageId: string | null = null,
) {
  let row = initial;
  const prisma = {
    business: {
      findUnique: jest.fn(async () => row),
      update: jest.fn(async ({ data }: { data: Partial<Business> }) => {
        row = { ...row, ...data };
        return row;
      }),
    },
  };
  const onboarding = {
    addPhoneNumber: jest
      .fn()
      .mockResolvedValue({ phoneNumberId: 'pn-1', alreadyVerified: false }),
    subscribeApp: jest.fn().mockResolvedValue(undefined),
    requestCode: jest.fn().mockResolvedValue(undefined),
    verifyCode: jest.fn().mockResolvedValue(undefined),
    register: jest.fn().mockResolvedValue(undefined),
    getPhoneNumber: jest
      .fn()
      .mockResolvedValue({ nameStatus: 'PENDING_REVIEW' }),
  };
  const twilio = { numberId: jest.fn(() => sandboxId) };
  const vonage = { numberId: jest.fn(() => vonageId) };
  const service = new WhatsAppConnectionService(
    prisma as unknown as PrismaService,
    onboarding as unknown as WhatsAppOnboardingClient,
    twilio as unknown as TwilioWhatsAppClient,
    vonage as unknown as VonageWhatsAppClient,
  );
  return { service, prisma, onboarding, current: () => row };
}

describe('WhatsAppConnectionService · WhatsApp sandbox', () => {
  const SANDBOX = 'twilio:+14155238886';

  it('connects the shop to the sandbox and back', async () => {
    const { service, onboarding, current } = setup(makeBusiness(), SANDBOX);

    const on = await service.useSandbox('b1');
    expect(on.status).toBe(WhatsAppConnectionStatus.CONNECTED);
    expect(on.sandbox).toEqual({
      available: true,
      inUse: true,
      provider: 'twilio',
      number: '+14155238886',
    });
    // No Meta lookup for a sandbox shop.
    await service.get('b1');
    expect(onboarding.getPhoneNumber).not.toHaveBeenCalled();

    const off = await service.stopSandbox('b1');
    expect(off.status).toBe(WhatsAppConnectionStatus.NOT_STARTED);
    expect(current().whatsappPhoneNumberId).toBeNull();
    expect(off.sandbox.inUse).toBe(false);
  });

  it('prefers Vonage when both sandboxes are set up', async () => {
    const { service, current } = setup(
      makeBusiness(),
      SANDBOX,
      'vonage:+14157386102',
    );
    const on = await service.useSandbox('b1');
    expect(current().whatsappPhoneNumberId).toBe('vonage:+14157386102');
    expect(on.sandbox).toMatchObject({
      provider: 'vonage',
      number: '+14157386102',
    });
  });

  it('refuses when no sandbox is configured', async () => {
    const { service } = setup(makeBusiness());
    await expect(service.useSandbox('b1')).rejects.toThrow(
      'No WhatsApp sandbox is set up',
    );
  });

  it('never replaces a real Meta connection', async () => {
    const { service } = setup(
      makeBusiness({
        whatsappPhoneNumberId: 'pn-1',
        whatsappStatus: WhatsAppConnectionStatus.CONNECTED,
      }),
      SANDBOX,
    );
    await expect(service.useSandbox('b1')).rejects.toThrow(
      'already connected',
    );
    await expect(service.stopSandbox('b1')).resolves.toMatchObject({
      phoneNumberId: 'pn-1',
    });
  });

  it('tells the owner when another shop has the sandbox', async () => {
    const { service, prisma } = setup(makeBusiness(), SANDBOX);
    prisma.business.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.useSandbox('b1')).rejects.toThrow(
      'Another shop is already using the WhatsApp sandbox',
    );
  });
});

describe('WhatsAppConnectionService', () => {
  it('adds the number, sends a code, then verifies and registers it', async () => {
    const { service, onboarding, current } = setup(makeBusiness());

    const sent = await service.requestCode('b1', 'SMS');
    expect(onboarding.addPhoneNumber).toHaveBeenCalledWith({
      countryCode: '220',
      nationalNumber: '7654321',
      verifiedName: 'Fatou Shop',
    });
    expect(onboarding.requestCode).toHaveBeenCalledWith('pn-1', 'SMS');
    expect(sent.status).toBe(WhatsAppConnectionStatus.CODE_SENT);

    const connected = await service.verifyCode('b1', '123456');
    expect(onboarding.verifyCode).toHaveBeenCalledWith('pn-1', '123456');
    expect(onboarding.subscribeApp).toHaveBeenCalled();
    expect(onboarding.register).toHaveBeenCalledWith('pn-1');
    expect(connected.status).toBe(WhatsAppConnectionStatus.CONNECTED);
    expect(current().whatsappConnectedAt).toBeInstanceOf(Date);
  });

  it('connects at once when the number is already verified in the WABA', async () => {
    const { service, onboarding } = setup(makeBusiness());
    onboarding.addPhoneNumber.mockResolvedValue({
      phoneNumberId: 'pn-9',
      alreadyVerified: true,
    });

    const view = await service.requestCode('b1', 'SMS');
    expect(onboarding.requestCode).not.toHaveBeenCalled();
    expect(onboarding.subscribeApp).toHaveBeenCalled();
    expect(onboarding.register).toHaveBeenCalledWith('pn-9');
    expect(view.status).toBe(WhatsAppConnectionStatus.CONNECTED);
  });

  it('does not mark the shop connected when the webhook subscription fails', async () => {
    const { service, onboarding, current } = setup(
      makeBusiness({
        whatsappPhoneNumberId: 'pn-1',
        whatsappStatus: WhatsAppConnectionStatus.CODE_SENT,
      }),
    );
    onboarding.subscribeApp.mockRejectedValue(new Error('no permission'));
    await expect(service.verifyCode('b1', '123456')).rejects.toThrow(
      'no permission',
    );
    expect(onboarding.register).not.toHaveBeenCalled();
    expect(current().whatsappStatus).toBe(WhatsAppConnectionStatus.CODE_SENT);
  });

  it('does not add the number to Meta twice when resending a code', async () => {
    const { service, onboarding } = setup(
      makeBusiness({
        whatsappPhoneNumberId: 'pn-1',
        whatsappStatus: WhatsAppConnectionStatus.CODE_SENT,
      }),
    );
    await service.requestCode('b1', 'VOICE');
    expect(onboarding.addPhoneNumber).not.toHaveBeenCalled();
    expect(onboarding.requestCode).toHaveBeenCalledWith('pn-1', 'VOICE');
  });

  it('keeps CODE_SENT when the code is wrong', async () => {
    const { service, onboarding, current } = setup(
      makeBusiness({
        whatsappPhoneNumberId: 'pn-1',
        whatsappStatus: WhatsAppConnectionStatus.CODE_SENT,
      }),
    );
    onboarding.verifyCode.mockRejectedValue(
      new BadRequestException('That code is not correct.'),
    );
    onboarding.getPhoneNumber.mockResolvedValue({
      codeVerificationStatus: 'NOT_VERIFIED',
    });

    await expect(service.verifyCode('b1', '000000')).rejects.toThrow(
      'not correct',
    );
    expect(onboarding.register).not.toHaveBeenCalled();
    expect(current().whatsappStatus).toBe(WhatsAppConnectionStatus.CODE_SENT);
  });

  it('retries register when Meta already verified the number', async () => {
    const { service, onboarding } = setup(
      makeBusiness({
        whatsappPhoneNumberId: 'pn-1',
        whatsappStatus: WhatsAppConnectionStatus.CODE_SENT,
      }),
    );
    onboarding.verifyCode.mockRejectedValue(new BadRequestException('used'));
    onboarding.getPhoneNumber.mockResolvedValue({
      codeVerificationStatus: 'VERIFIED',
    });

    const result = await service.verifyCode('b1', '123456');
    expect(onboarding.register).toHaveBeenCalledWith('pn-1');
    expect(result.status).toBe(WhatsAppConnectionStatus.CONNECTED);
  });

  it('refuses to verify before a code was sent', async () => {
    const { service } = setup(makeBusiness());
    await expect(service.verifyCode('b1', '123456')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('resets progress when the number changes', async () => {
    const { service, current } = setup(
      makeBusiness({
        whatsappPhoneNumberId: 'pn-1',
        whatsappStatus: WhatsAppConnectionStatus.CODE_SENT,
      }),
    );
    const view = await service.setNumber('b1', {
      countryCode: '+220',
      phoneNumber: '300 0000',
    });
    expect(view.phoneNumber).toBe('2203000000');
    expect(current().whatsappPhoneNumberId).toBeNull();
    expect(current().whatsappStatus).toBe(WhatsAppConnectionStatus.NOT_STARTED);
  });

  it('blocks changing the number once connected', async () => {
    const { service } = setup(
      makeBusiness({ whatsappStatus: WhatsAppConnectionStatus.CONNECTED }),
    );
    await expect(
      service.setNumber('b1', { countryCode: '220', phoneNumber: '3000000' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns 409 when another shop already has the number', async () => {
    const { service, prisma } = setup(makeBusiness());
    prisma.business.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      service.setNumber('b1', { countryCode: '220', phoneNumber: '3000000' }),
    ).rejects.toThrow(ConflictException);
  });

  it('includes the Meta name review status once connected', async () => {
    const { service } = setup(
      makeBusiness({
        whatsappPhoneNumberId: 'pn-1',
        whatsappStatus: WhatsAppConnectionStatus.CONNECTED,
      }),
    );
    await expect(service.get('b1')).resolves.toMatchObject({
      nameStatus: 'PENDING_REVIEW',
      formattedPhoneNumber: '+220 765 4321',
    });
  });

  it('still returns stored fields when Meta is unreachable', async () => {
    const { service, onboarding } = setup(
      makeBusiness({
        whatsappPhoneNumberId: 'pn-1',
        whatsappStatus: WhatsAppConnectionStatus.CONNECTED,
      }),
    );
    onboarding.getPhoneNumber.mockRejectedValue(new Error('down'));
    const view = await service.get('b1');
    expect(view.status).toBe(WhatsAppConnectionStatus.CONNECTED);
    expect(view.nameStatus).toBeUndefined();
  });
});
