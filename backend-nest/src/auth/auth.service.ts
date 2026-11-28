import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { promisify } from 'node:util';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { LoginDto, RegisterDto } from './credentials.dto';

const derive = promisify(scrypt);
const publicUser = { id: true, email: true, createdAt: true } as const;
const digest = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly db: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(input: RegisterDto) {
    const salt = randomBytes(16).toString('hex');
    const hash = (await derive(input.password, salt, 64)) as Buffer;
    const passwordHash = `${salt}:${hash.toString('hex')}`;
    try {
      return await this.db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { email: input.email, passwordHash },
          select: publicUser,
        });
        return this.createSession(tx, user);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }
      throw error;
    }
  }

  async login(input: LoginDto) {
    const user = await this.db.user.findUnique({
      where: { email: input.email },
    });
    // Derive a hash for unknown accounts too, keeping the failure path comparable.
    const [salt, stored] = user?.passwordHash.split(':') ?? [
      '0'.repeat(32),
      '0'.repeat(128),
    ];
    const actual = (await derive(input.password, salt, 64)) as Buffer;
    if (!timingSafeEqual(actual, Buffer.from(stored, 'hex')) || !user) {
      throw new UnauthorizedException('Incorrect email or password.');
    }
    return this.createSession(this.db, {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
    });
  }

  private async createSession(
    db: Prisma.TransactionClient,
    user: { id: string; email: string; createdAt: Date },
  ) {
    const exp = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60;
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      jti: randomUUID(),
      exp,
    });
    const expiresAt = new Date(exp * 1000);
    await db.session.create({
      data: { tokenHash: digest(accessToken), userId: user.id, expiresAt },
    });
    return { user, accessToken, expiresAt };
  }

  async authenticate(token: string) {
    let payload: { sub: string; jti: string; exp: number };
    try {
      payload = await this.jwt.verifyAsync(token);
      if (
        typeof payload.sub !== 'string' ||
        typeof payload.jti !== 'string' ||
        typeof payload.exp !== 'number'
      )
        throw new Error('Invalid claims');
    } catch {
      throw new UnauthorizedException(
        'Your session has expired. Sign in again.',
      );
    }
    const session = await this.db.session.findUnique({
      where: { tokenHash: digest(token) },
      include: { user: { select: publicUser } },
    });
    if (
      !session ||
      session.userId !== payload.sub ||
      session.expiresAt <= new Date()
    )
      throw new UnauthorizedException(
        'Your session has expired. Sign in again.',
      );
    return session;
  }

  async logout(sessionId: string) {
    await this.db.session.deleteMany({ where: { id: sessionId } });
  }
}
