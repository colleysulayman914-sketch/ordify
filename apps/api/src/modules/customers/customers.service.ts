import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import type { UpsertCustomerDto } from './dto/upsert-customer.dto';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async upsertByPhone(dto: UpsertCustomerDto) {
    try {
      return await this.prisma.customer.upsert({
        where: { phone: dto.phone },
        create: {
          id: newId(),
          phone: dto.phone,
          name: dto.name,
          whatsappId: dto.whatsappId,
        },
        update: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.whatsappId !== undefined
            ? { whatsappId: dto.whatsappId }
            : {}),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Customer phone or WhatsApp ID is already in use.',
        );
      }
      throw error;
    }
  }
}
