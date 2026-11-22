import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { BusinessRole } from '../../generated/prisma/client';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ActiveSubscriptionGuard } from '../subscriptions/active-subscription.guard';
import { ConversationsService } from './conversations.service';

export class StaffReplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  body!: string;
}

@Controller('businesses/:businessId/conversations')
@UseGuards(JwtAuthGuard, ActiveSubscriptionGuard, RolesGuard)
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  list(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.conversations.list(businessId);
  }

  @Get(':conversationId')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  thread(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ) {
    return this.conversations.thread(businessId, conversationId);
  }

  @Post(':conversationId/messages')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  reply(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: StaffReplyDto,
  ) {
    return this.conversations.reply(
      businessId,
      conversationId,
      user.userId,
      dto.body,
    );
  }

  @Post(':conversationId/take-over')
  @HttpCode(200)
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  takeOver(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ) {
    return this.conversations.takeOver(businessId, conversationId);
  }

  @Post(':conversationId/hand-back')
  @HttpCode(200)
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  handBack(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ) {
    return this.conversations.handBack(businessId, conversationId);
  }
}
