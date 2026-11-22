import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { PrismaModule } from '../../common/prisma';
import { CartModule } from '../cart/cart.module';
import { InventoryModule } from '../inventory/inventory.module';
import { OrdersModule } from '../orders/orders.module';
import { ProductsModule } from '../products/products.module';
import { AiOrchestrator } from './ai.orchestrator';
import { CommerceToolsService } from './ai.tools';
import { AI_PROVIDER, type AiProvider } from './ai.types';
import { MockAiProvider } from './providers/mock.provider';
import { OpenAiProvider } from './providers/openai.provider';

@Module({
  imports: [
    PrismaModule,
    ProductsModule,
    InventoryModule,
    CartModule,
    OrdersModule,
  ],
  providers: [
    CommerceToolsService,
    MockAiProvider,
    OpenAiProvider,
    {
      provide: AI_PROVIDER,
      inject: [APP_CONFIG, MockAiProvider, OpenAiProvider],
      useFactory: (
        config: AppConfig,
        mock: MockAiProvider,
        openai: OpenAiProvider,
      ): AiProvider => {
        switch (config.AI_PROVIDER) {
          case 'openai':
            return openai;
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
