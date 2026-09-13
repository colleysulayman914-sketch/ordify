import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import { hashPassword, verifyPassword } from './password';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existing !== null) {
      throw new ConflictException('Email is already registered.');
    }

    const user = await this.prisma.user.create({
      data: {
        id: newId(),
        email: dto.email.toLowerCase(),
        name: dto.name,
        passwordHash: await hashPassword(dto.password),
      },
    });

    return this.tokenResponse(user.id, user.email);
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (user === null) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const ok = await verifyPassword(dto.password, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    return this.tokenResponse(user.id, user.email);
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        platformRole: true,
        createdAt: true,
        memberships: {
          select: { businessId: true, role: true },
        },
      },
    });
    if (user === null) {
      throw new UnauthorizedException('User no longer exists.');
    }
    return user;
  }

  private tokenResponse(userId: string, email: string) {
    const options: JwtSignOptions = {
      secret: this.config.JWT_SECRET,
      expiresIn: this.config.JWT_EXPIRES_IN as JwtSignOptions['expiresIn'],
    };
    const accessToken = this.jwt.sign({ sub: userId, email }, options);
    return { accessToken };
  }
}
