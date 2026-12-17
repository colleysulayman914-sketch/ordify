import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CommonModule } from './common/common.module';
import { AppConfigModule } from './common/config';
import { LoggingModule } from './common/logging';
import { HttpModule } from './common/http';
import { PrismaModule } from './common/prisma';
import { QueueModule } from './common/queue';
import { AuthModule } from './modules/auth/auth.module';
import { AdminModule } from './modules/admin/admin.module';
import { AiModule } from './modules/ai/ai.module';
import { BusinessesModule } from './modules/businesses/businesses.module';
import { CustomersModule } from './modules/customers/customers.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { ProductsModule } from './modules/products/products.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { CartModule } from './modules/cart/cart.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { KeepAliveModule } from './modules/keep-alive/keep-alive.module';

@Module({
  // Import order is intentional. Only AppConfigModule is @Global().
  // Domains depend on common; common never depends on domains.
  imports: [
    AppConfigModule,
    LoggingModule,
    HttpModule,
    CommonModule,
    PrismaModule,
    QueueModule,

    AuthModule,
    AdminModule,
    BusinessesModule,
    CustomersModule,
    CatalogModule,
    ProductsModule,
    InventoryModule,
    CartModule,
    OrdersModule,
    PaymentsModule,
    SubscriptionsModule,
    AiModule,
    WhatsAppModule,
    ConversationsModule,
    BookingsModule,
    KeepAliveModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
