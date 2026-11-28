import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthService } from './auth.service';

export type AuthSession = Awaited<ReturnType<AuthService['authenticate']>>;
export type AuthenticatedRequest = Request & { session: AuthSession };
export const PUBLIC_ROUTE = 'auth:public';
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const CurrentUserId = createParamDecorator(
  (_: unknown, context: ExecutionContext): string =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().session.userId,
);
export const CurrentSession = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthSession =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().session,
);
