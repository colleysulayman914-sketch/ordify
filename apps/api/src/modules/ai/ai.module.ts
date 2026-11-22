import Anthropic from '@anthropic-ai/sdk';
import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { PrismaModule } from '../../common/prisma';
import { BookingsModule } from '../bookings/bookings.module';
import { CartModule } from '../cart/cart.module';
import { InventoryModule } from '../inventory/inventory.module';
import { OrdersModule } from '../orders/orders.module';
import { ProductsModule } from '../products/products.module';
import { AiOrchestrator } from './ai.orchestrator';
import { CommerceToolsService } from './ai.tools';
import { AI_PROVIDER, type AiProvider } from './ai.types';
import {
  ANTHROPIC_CLIENT,
  AnthropicProvider,
} from './providers/anthropic.provider';
import { MockAiProvider } from './providers/mock.provider';

@Module({
  imports: [
    PrismaModule,
    ProductsModule,
    InventoryModule,
    CartModule,
    OrdersModule,
    BookingsModule,
  ],
  providers: [
    CommerceToolsService,
    MockAiProvider,
    {
      provide: ANTHROPIC_CLIENT,
      inject: [APP_CONFIG],
      // Constructed lazily on first request, so a missing key only matters
      // when AI_PROVIDER=anthropic (the orchestrator checks that first).
      useFactory: (config: AppConfig): Anthropic =>
        new Anthropic({ apiKey: config.ANTHROPIC_API_KEY ?? null }),
    },
    AnthropicProvider,
    {
      provide: AI_PROVIDER,
      inject: [APP_CONFIG, MockAiProvider, AnthropicProvider],
      useFactory: (
        config: AppConfig,
        mock: MockAiProvider,
        anthropic: AnthropicProvider,
      ): AiProvider => {
        switch (config.AI_PROVIDER) {
          case 'anthropic':
            return anthropic;
          case 'mock':
          default:
            return mock;
        }
      },
    },
    AiOrchestrator,
  ],
  exports: [AiOrchestrator, CommerceToolsService],
})
export class AiModule {}
