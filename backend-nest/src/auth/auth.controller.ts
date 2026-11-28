import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentSession, Public, type AuthSession } from './auth.decorators';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto } from './credentials.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  register(@Body() input: RegisterDto) {
    return this.auth.register(input);
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  login(@Body() input: LoginDto) {
    return this.auth.login(input);
  }

  @Get('me')
  me(@CurrentSession() session: AuthSession) {
    return session.user;
  }

  @Post('logout')
  @HttpCode(204)
  logout(@CurrentSession() session: AuthSession) {
    return this.auth.logout(session.id);
  }
}
