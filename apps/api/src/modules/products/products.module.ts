import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma';
import { AuthModule } from '../auth/auth.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { PriceNegotiationService } from './price-negotiation.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [PrismaModule, AuthModule, SubscriptionsModule],
  controllers: [ProductsController],
  providers: [ProductsService, PriceNegotiationService],
  exports: [ProductsService, PriceNegotiationService],
})
export class ProductsModule {}
