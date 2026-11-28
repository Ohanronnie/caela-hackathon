import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import 'dotenv/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaService } from './prisma.service';
import { AuthService } from './auth/auth.service';
import { AuthController } from './auth/auth.controller';
import { CoursesController } from './courses/courses.controller';
import { DocumentsController } from './documents/documents.controller';
import { DocumentsService } from './documents/documents.service';
import { ChatsController } from './courses/chats.controller';
import { QuizzesController } from './courses/quizzes.controller';
import { ChallengesController } from './courses/challenges.controller';
import { ChallengesService } from './courses/challenges.service';
import { ChallengeQuestionsService } from './courses/challenge-questions.service';
import { LecturesController } from './lectures/lectures.controller';
import { LectureStreamService } from './lectures/lecture-stream.service';
import { LectureNotesService } from './lectures/lecture-notes.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret || Buffer.byteLength(secret) < 32)
          throw new Error('JWT_SECRET must contain at least 32 bytes.');
        return {
          secret,
          signOptions: {
            algorithm: 'HS256',
            issuer: 'caela',
            audience: 'caela-app',
          },
          verifyOptions: {
            algorithms: ['HS256'],
            issuer: 'caela',
            audience: 'caela-app',
          },
        };
      },
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
  ],
  controllers: [
    AppController,
    AuthController,
    CoursesController,
    DocumentsController,
    ChatsController,
    QuizzesController,
    ChallengesController,
    LecturesController,
  ],
  providers: [
    AppService,
    PrismaService,
    AuthService,
    DocumentsService,
    ChallengesService,
    ChallengeQuestionsService,
    LectureStreamService,
    LectureNotesService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
