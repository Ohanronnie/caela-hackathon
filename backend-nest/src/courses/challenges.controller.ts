import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CurrentUserId, Public } from '../auth/auth.decorators';
import { ChallengesService } from './challenges.service';

@Controller()
export class ChallengesController {
  constructor(private readonly challenges: ChallengesService) {}

  @Public()
  @Get('documents/:documentId/challenge')
  summary(@Param('documentId') documentId: string) {
    return this.challenges.summary(documentId);
  }

  @Get('documents/:documentId/challenge/mine')
  mine(
    @Param('documentId') documentId: string,
    @CurrentUserId() userId: string,
  ) {
    return this.challenges.summary(documentId, userId);
  }

  @Post('documents/:documentId/challenge/join')
  join(
    @Param('documentId') documentId: string,
    @CurrentUserId() userId: string,
  ) {
    return this.challenges.join(documentId, userId);
  }

  @Get('challenge-attempts/:id')
  get(@Param('id') id: string, @CurrentUserId() userId: string) {
    return this.challenges.get(id, userId);
  }

  @Post('challenge-attempts/:id')
  act(
    @Param('id') id: string,
    @CurrentUserId() userId: string,
    @Body() input: Record<string, unknown>,
  ) {
    return this.challenges.act(id, userId, input);
  }
}
