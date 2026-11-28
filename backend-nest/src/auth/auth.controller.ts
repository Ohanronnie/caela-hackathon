import { Body, Controller, Get, Headers, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto } from './credentials.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  register(@Body() input: RegisterDto) {
    return this.auth.register(input);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  login(@Body() input: LoginDto) {
    return this.auth.login(input);
  }

  @Get('me')
  async me(@Headers('authorization') header?: string) {
    return (await this.auth.authenticate(header)).user;
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Headers('authorization') header?: string) {
    return this.auth.logout(header);
  }
}
