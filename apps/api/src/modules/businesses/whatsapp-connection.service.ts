import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  WhatsAppConnectionStatus,
  type Business,
} from '../../generated/prisma/client';
import { PrismaService } from '../../common/prisma';
import {
  WhatsAppOnboardingClient,
  type CodeMethod,
} from '../whatsapp/whatsapp-onboarding.client';
import { isTwilioNumberId } from '../whatsapp/twilio';
import { TwilioWhatsAppClient } from '../whatsapp/twilio.client';
import { isVonageNumberId } from '../whatsapp/vonage';
import { VonageWhatsAppClient } from '../whatsapp/vonage.client';
import type { SetWhatsAppNumberDto } from './dto/whatsapp-connection.dto';
import { formatWhatsAppPhone, parseWhatsAppPhone } from './whatsapp-phone';

export const NUMBER_TAKEN_MESSAGE =
  'This WhatsApp number is already connected to another shop.';

export interface WhatsAppConnectionView {
  countryCode: string | null;
  phoneNumber: string | null;
  formattedPhoneNumber: string | null;
  displayName: string | null;
  status: WhatsAppConnectionStatus;
  phoneNumberId: string | null;
  connectedAt: Date | null;
  /** Meta display-name review status, e.g. PENDING_REVIEW or APPROVED. */
  nameStatus?: string;
  /** A provider's WhatsApp sandbox, for testing without our own Meta app. */
  sandbox: {
    /** A sandbox (Vonage or Twilio) is set up on the server. */
    available: boolean;
    /** This shop is answering on the sandbox. */
    inUse: boolean;
    provider: 'vonage' | 'twilio' | null;
    /** The sandbox number customers message, e.g. +14157386102. */
    number: string | null;
  };
}

function isSandboxNumberId(id: string | null | undefined): boolean {
  return isTwilioNumberId(id) || isVonageNumberId(id);
}

/**
 * Connects a shop's own phone number to Ordify's WhatsApp Business Account:
 * add the number, send a code by SMS/voice, verify it, then register it.
 */
@Injectable()
export class WhatsAppConnectionService {
  private readonly logger = new Logger(WhatsAppConnectionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly onboarding: WhatsAppOnboardingClient,
    private readonly twilio: TwilioWhatsAppClient,
    private readonly vonage: VonageWhatsAppClient,
  ) {}

  async get(businessId: string): Promise<WhatsAppConnectionView> {
    const business = await this.load(businessId);
    const view = this.toView(business);
    if (
      business.whatsappStatus !== WhatsAppConnectionStatus.CONNECTED ||
      business.whatsappPhoneNumberId === null ||
      isSandboxNumberId(business.whatsappPhoneNumberId)
    ) {
      return view;
    }
    try {
      const info = await this.onboarding.getPhoneNumber(
        business.whatsappPhoneNumberId,
      );
      return { ...view, nameStatus: info.nameStatus };
    } catch (error) {
      this.logger.warn(
        { businessId, err: error instanceof Error ? error.message : error },
        'Could not fetch WhatsApp number status from Meta',
      );
      return view;
    }
  }

  async setNumber(
    businessId: string,
    dto: SetWhatsAppNumberDto,
  ): Promise<WhatsAppConnectionView> {
    const business = await this.load(businessId);
    if (business.whatsappStatus === WhatsAppConnectionStatus.CONNECTED) {
      throw new BadRequestException(
        'This shop is already connected to WhatsApp. Contact support to change its number.',
      );
    }
    const phone = parseWhatsAppPhone(dto.countryCode, dto.phoneNumber);
    const numberChanged = phone.fullNumber !== business.whatsappPhoneNumber;

    const updated = await this.saveUnique(businessId, {
      whatsappCountryCode: phone.countryCode,
      whatsappPhoneNumber: phone.fullNumber,
      whatsappDisplayName:
        dto.displayName?.trim() ?? business.whatsappDisplayName,
      // A new number has to be added to Meta and verified from scratch.
      ...(numberChanged
        ? {
            whatsappPhoneNumberId: null,
            whatsappStatus: WhatsAppConnectionStatus.NOT_STARTED,
          }
        : {}),
    });
    return this.toView(updated);
  }

  async requestCode(
    businessId: string,
    method: CodeMethod,
  ): Promise<WhatsAppConnectionView> {
    let business = await this.load(businessId);
    if (business.whatsappStatus === WhatsAppConnectionStatus.CONNECTED) {
      throw new BadRequestException('This shop is already connected.');
    }
    if (
      business.whatsappCountryCode === null ||
      business.whatsappPhoneNumber === null
    ) {
      throw new BadRequestException('Add the shop WhatsApp number first.');
    }

    if (business.whatsappPhoneNumberId === null) {
      const { phoneNumberId, alreadyVerified } =
        await this.onboarding.addPhoneNumber({
          countryCode: business.whatsappCountryCode,
          nationalNumber: business.whatsappPhoneNumber.slice(
            business.whatsappCountryCode.length,
          ),
          verifiedName: displayNameFor(business),
        });
      business = await this.saveUnique(businessId, {
        whatsappPhoneNumberId: phoneNumberId,
      });
      // Ordify's team already confirmed this number in WhatsApp Manager, so
      // Meta will not send another code: finish connecting it now.
      if (alreadyVerified) {
        return this.connect(businessId, phoneNumberId);
      }
    }

    await this.onboarding.requestCode(business.whatsappPhoneNumberId!, method);

    const updated = await this.prisma.business.update({
      where: { id: businessId },
      data: { whatsappStatus: WhatsAppConnectionStatus.CODE_SENT },
    });
    return this.toView(updated);
  }

  async verifyCode(
    businessId: string,
    code: string,
  ): Promise<WhatsAppConnectionView> {
    const business = await this.load(businessId);
    if (business.whatsappStatus === WhatsAppConnectionStatus.CONNECTED) {
      return this.toView(business);
    }
    const phoneNumberId = business.whatsappPhoneNumberId;
    if (
      business.whatsappStatus !== WhatsAppConnectionStatus.CODE_SENT ||
      phoneNumberId === null
    ) {
      throw new BadRequestException('Send a verification code first.');
    }

    try {
      await this.onboarding.verifyCode(phoneNumberId, code);
    } catch (error) {
      // A retry after a failed register: Meta already verified this number,
      // so the code was used up. Carry on to register.
      if (!(await this.isAlreadyVerified(phoneNumberId))) throw error;
    }

    return this.connect(businessId, phoneNumberId);
  }

  private async connect(
    businessId: string,
    phoneNumberId: string,
  ): Promise<WhatsAppConnectionView> {
    // Webhooks first: a number that is registered but whose WABA has no app
    // subscribed looks connected yet never receives a customer message.
    await this.onboarding.subscribeApp();
    await this.onboarding.register(phoneNumberId);

    const updated = await this.prisma.business.update({
      where: { id: businessId },
      data: {
        whatsappStatus: WhatsAppConnectionStatus.CONNECTED,
        whatsappConnectedAt: new Date(),
      },
    });
    return this.toView(updated);
  }

  /**
   * Answer customers on a provider's WhatsApp sandbox (Vonage, else Twilio)
   * instead of the shop's own number, e.g. while the Meta app is waiting for
   * review. One shop per sandbox number at a time.
   */
  async useSandbox(businessId: string): Promise<WhatsAppConnectionView> {
    const numberId = this.sandboxNumberId();
    if (numberId === null) {
      throw new BadRequestException(
        'No WhatsApp sandbox is set up on the server yet (Vonage or Twilio settings).',
      );
    }
    const business = await this.load(businessId);
    if (business.whatsappPhoneNumberId === numberId) {
      return this.toView(business);
    }
    if (business.whatsappStatus === WhatsAppConnectionStatus.CONNECTED) {
      throw new BadRequestException(
        'This shop is already connected to its own WhatsApp number.',
      );
    }
    try {
      const updated = await this.prisma.business.update({
        where: { id: businessId },
        data: {
          whatsappPhoneNumberId: numberId,
          whatsappStatus: WhatsAppConnectionStatus.CONNECTED,
          whatsappConnectedAt: new Date(),
        },
      });
      return this.toView(updated);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Another shop is already using the WhatsApp sandbox. Stop it there first.',
        );
      }
      throw error;
    }
  }

  /** Stop using the sandbox, so the shop can connect its own number. */
  async stopSandbox(businessId: string): Promise<WhatsAppConnectionView> {
    const business = await this.load(businessId);
    if (!isSandboxNumberId(business.whatsappPhoneNumberId)) {
      return this.toView(business);
    }
    const updated = await this.prisma.business.update({
      where: { id: businessId },
      data: {
        whatsappPhoneNumberId: null,
        whatsappStatus: WhatsAppConnectionStatus.NOT_STARTED,
        whatsappConnectedAt: null,
      },
    });
    return this.toView(updated);
  }

  /** The sandbox number id to offer: Vonage when set up, else Twilio. */
  private sandboxNumberId(): string | null {
    return this.vonage.numberId() ?? this.twilio.numberId();
  }

  private toView(business: Business): WhatsAppConnectionView {
    const current = business.whatsappPhoneNumberId;
    const inUse = isSandboxNumberId(current);
    const id = inUse ? current! : this.sandboxNumberId();
    return {
      ...baseView(business),
      sandbox: {
        available: this.sandboxNumberId() !== null,
        inUse,
        provider:
          id === null ? null : isVonageNumberId(id) ? 'vonage' : 'twilio',
        number: id === null ? null : id.slice(id.indexOf(':') + 1),
      },
    };
  }

  private async isAlreadyVerified(phoneNumberId: string): Promise<boolean> {
    try {
      const info = await this.onboarding.getPhoneNumber(phoneNumberId);
      return info.codeVerificationStatus === 'VERIFIED';
    } catch {
      return false;
    }
  }

  private async load(businessId: string): Promise<Business> {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
    });
    if (business === null) {
      throw new NotFoundException('Business not found.');
    }
    return business;
  }

  private async saveUnique(
    businessId: string,
    data: Prisma.BusinessUpdateInput,
  ): Promise<Business> {
    try {
      return await this.prisma.business.update({
        where: { id: businessId },
        data,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(NUMBER_TAKEN_MESSAGE);
      }
      throw error;
    }
  }
}

function displayNameFor(business: Business): string {
  return business.whatsappDisplayName ?? business.name;
}

function baseView(business: Business): Omit<WhatsAppConnectionView, 'sandbox'> {
  return {
    countryCode: business.whatsappCountryCode,
    phoneNumber: business.whatsappPhoneNumber,
    formattedPhoneNumber: formatWhatsAppPhone(
      business.whatsappCountryCode,
      business.whatsappPhoneNumber,
    ),
    displayName: displayNameFor(business),
    status: business.whatsappStatus,
    phoneNumberId: business.whatsappPhoneNumberId,
    connectedAt: business.whatsappConnectedAt,
  };
}
