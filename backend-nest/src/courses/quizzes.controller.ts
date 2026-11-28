import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { CurrentUserId } from '../auth/auth.decorators';
import { PrismaService } from '../prisma.service';
import {
  quizSnapshot,
  transition,
  type QuizState,
  type Question,
} from './quizzes';

@Controller('quizzes')
export class QuizzesController {
  constructor(private readonly db: PrismaService) {}

  private async owned(id: string, userId: string) {
    const quiz = await this.db.quiz.findFirst({
      where: { id, chat: { course: { userId } } },
    });
    if (!quiz) throw new NotFoundException('Quiz not found.');
    return quiz;
  }

  @Get(':id')
  async get(@Param('id') id: string, @CurrentUserId() userId: string) {
    const quiz = await this.owned(id, userId);
    return quizSnapshot(
      quiz.id,
      quiz.title,
      quiz.questions as Question[],
      quiz.state as QuizState,
      quiz.revision,
    );
  }

  @Post(':id')
  async act(
    @Param('id') id: string,
    @CurrentUserId() userId: string,
    @Body() input: Record<string, unknown>,
  ) {
    const quiz = await this.owned(id, userId);
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new BadRequestException('Invalid quiz action.');
    if (input.revision !== quiz.revision)
      throw new ConflictException('Quiz changed. Refresh to continue.');
    const questions = quiz.questions as Question[];
    let state: QuizState;
    try {
      state = transition(quiz.state as QuizState, questions, input, Date.now());
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Invalid quiz action.',
      );
    }
    const saved = await this.db.quiz.updateMany({
      where: { id, revision: quiz.revision },
      data: { state, revision: { increment: 1 } },
    });
    if (!saved.count)
      throw new ConflictException('Quiz changed. Refresh to continue.');
    return quizSnapshot(id, quiz.title, questions, state, quiz.revision + 1);
  }

  @Post(':id/review')
  async review(
    @Param('id') id: string,
    @CurrentUserId() userId: string,
    @Body() input: Record<string, unknown>,
  ) {
    const quiz = await this.owned(id, userId);
    const state = quiz.state as QuizState;
    const snapshot = quizSnapshot(
      id,
      quiz.title,
      quiz.questions as Question[],
      state,
      quiz.revision,
    );
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new BadRequestException('Invalid review request.');
    const index = input.index;
    if (
      typeof index !== 'number' ||
      !Number.isInteger(index) ||
      !snapshot.questions[index]?.feedback
    )
      throw new BadRequestException(
        'Submit this question before reviewing it.',
      );
    const question = (quiz.questions as Question[])[index];
    const chat = await this.db.courseChat.findUniqueOrThrow({
      where: { id: quiz.chatId },
    });
    const review = await this.db.courseChat.create({
      data: { courseId: chat.courseId, title: `Review: ${quiz.title}` },
    });
    return {
      chatId: review.id,
      courseId: chat.courseId,
      prompt: `Show a worked solution for this quiz question. Explain the reasoning and any mistakes in my answer.\n\nQuestion: ${question.prompt}\nChoices: ${question.choices.join('; ')}\nMy answer: ${state.answers[index] ?? 'Unanswered'}\nCorrect answer: ${question.answer}\nExplanation: ${question.explanation}\nCourse PDF pages: ${question.pages.join(', ')}`,
    };
  }
}
