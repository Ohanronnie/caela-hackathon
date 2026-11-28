import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma.service';
import { DocumentsService } from '../documents/documents.service';
import { ChallengeQuestionsService } from './challenge-questions.service';
import {
  correct,
  initialQuizState,
  quizSnapshot,
  transition,
  type Question,
  type QuizState,
} from './quizzes';

export const challengeCount = 20;
export const challengeSeconds = 300;

export function weeklyWindow(now = Date.now()) {
  const startsAt = new Date(now);
  startsAt.setUTCHours(0, 0, 0, 0);
  startsAt.setUTCDate(startsAt.getUTCDate() - ((startsAt.getUTCDay() + 6) % 7));
  return { startsAt, endsAt: new Date(startsAt.getTime() + 7 * 86400000) };
}

const ranked = (challengeId: string, now: number) => ({
  challengeId,
  OR: [{ finishedAt: { not: null } }, { deadline: { lte: new Date(now) } }],
});
const studentName = (userId: string, documentId: string) =>
  `Student ${createHash('sha256').update(`${documentId}:${userId}`).digest('hex').slice(0, 6).toUpperCase()}`;

@Injectable()
export class ChallengesService {
  constructor(
    private readonly db: PrismaService,
    private readonly documents: DocumentsService,
    private readonly generator: ChallengeQuestionsService,
  ) {}

  async summary(documentId: string, userId?: string) {
    documentId = await this.publicSource(documentId);
    const now = Date.now();
    const window = weeklyWindow(now);
    const challenge = await this.db.weeklyChallenge.findUnique({
      where: { documentId_startsAt: { documentId, startsAt: window.startsAt } },
      select: { id: true },
    });
    const base = {
      ...window,
      count: challengeCount,
      seconds: challengeSeconds,
      canJoin: now + challengeSeconds * 1000 <= window.endsAt.getTime(),
    };
    if (!challenge)
      return { ...base, participants: 0, leaderboard: [], attempt: null };
    const filter = ranked(challenge.id, now);
    const [participants, rows, mine] = await Promise.all([
      this.db.challengeAttempt.count({ where: { challengeId: challenge.id } }),
      this.db.challengeAttempt.findMany({
        where: filter,
        orderBy: [{ score: 'desc' }, { id: 'asc' }],
        take: 20,
        select: { id: true, userId: true, score: true },
      }),
      userId
        ? this.db.challengeAttempt.findUnique({
            where: {
              challengeId_userId: { challengeId: challenge.id, userId },
            },
          })
        : null,
    ]);
    const finished =
      mine && (mine.finishedAt !== null || mine.deadline.getTime() <= now);
    const rank = finished
      ? 1 +
        (await this.db.challengeAttempt.count({
          where: { ...filter, score: { gt: mine.score } },
        }))
      : null;
    return {
      ...base,
      participants,
      leaderboard: rows.map((row) => ({
        id: row.id,
        name:
          row.userId === userId ? 'You' : studentName(row.userId, documentId),
        score: row.score,
        rank: rows.findIndex((other) => other.score === row.score) + 1,
      })),
      attempt: mine
        ? {
            id: mine.id,
            finished: !!finished,
            score: finished ? mine.score : null,
            rank,
          }
        : null,
    };
  }

  async join(documentId: string, userId: string) {
    // Generating questions never consumes an attempt or starts the student's timer.
    documentId = await this.publicSource(documentId);
    const window = weeklyWindow();
    let challenge = await this.db.weeklyChallenge.upsert({
      where: { documentId_startsAt: { documentId, startsAt: window.startsAt } },
      create: { documentId, ...window },
      update: {},
    });
    const existing = await this.db.challengeAttempt.findUnique({
      where: { challengeId_userId: { challengeId: challenge.id, userId } },
    });
    if (existing) return { id: existing.id };
    if (!(challenge.questions as Question[]).length) {
      const lease = new Date(Date.now() + 150000);
      const acquired = await this.db.weeklyChallenge.updateMany({
        where: {
          id: challenge.id,
          questions: { equals: [] },
          OR: [
            { generatingUntil: null },
            { generatingUntil: { lt: new Date() } },
          ],
        },
        data: { generatingUntil: lease },
      });
      if (!acquired.count)
        throw new ConflictException(
          'This week’s questions are being prepared. Try joining again shortly.',
        );
      try {
        const document = await this.documents.published(documentId);
        const questions = await this.generator.generate(document);
        const saved = await this.db.weeklyChallenge.updateMany({
          where: { id: challenge.id, generatingUntil: lease },
          data: { questions, generatingUntil: null },
        });
        if (!saved.count)
          throw new ConflictException(
            'Question preparation timed out. Try joining again.',
          );
      } catch (cause) {
        await this.db.weeklyChallenge.updateMany({
          where: { id: challenge.id, generatingUntil: lease },
          data: { generatingUntil: null },
        });
        if (
          cause instanceof ConflictException ||
          cause instanceof ServiceUnavailableException
        )
          throw cause;
        console.error(
          'Weekly challenge generation failed',
          cause instanceof Error ? cause.message : 'Unknown error',
        );
        throw new ServiceUnavailableException(
          'Could not prepare this week’s questions. Try again.',
        );
      }
      challenge = await this.db.weeklyChallenge.findUniqueOrThrow({
        where: { id: challenge.id },
      });
    }
    // Recheck publication and the week after the potentially slow generation request.
    await this.publicSource(documentId);
    const now = Date.now();
    if (now + challengeSeconds * 1000 > challenge.endsAt.getTime())
      throw new ConflictException(
        'Joining has closed for this week. The next challenge opens Monday at 00:00 UTC.',
      );
    const questions = challenge.questions as Question[];
    const state = transition(
      initialQuizState(challengeCount),
      questions,
      {
        type: 'start',
        count: challengeCount,
        seconds: challengeSeconds,
        feedback: 'end',
      },
      now,
    );
    const attempt = await this.db.challengeAttempt.upsert({
      where: { challengeId_userId: { challengeId: challenge.id, userId } },
      create: {
        challengeId: challenge.id,
        userId,
        state,
        deadline: new Date(state.deadline!),
      },
      update: {},
      select: { id: true },
    });
    return attempt;
  }

  private async publicSource(documentId: string) {
    const document = await this.documents.detail(documentId, null);
    if (!document.challengeDocumentId)
      throw new NotFoundException('The source PDF is no longer public.');
    return document.challengeDocumentId;
  }

  private async owned(id: string, userId: string) {
    const attempt = await this.db.challengeAttempt.findFirst({
      where: { id, userId, challenge: { document: { isPublic: true } } },
      include: { challenge: true },
    });
    if (!attempt)
      throw new NotFoundException(
        'Challenge attempt not found or PDF is private.',
      );
    return attempt;
  }

  async get(id: string, userId: string) {
    const attempt = await this.owned(id, userId);
    const now = Date.now();
    const snapshot = quizSnapshot(
      id,
      'Weekly challenge',
      attempt.challenge.questions as Question[],
      attempt.state as QuizState,
      attempt.revision,
      now,
    );
    const rank = snapshot.finish
      ? 1 +
        (await this.db.challengeAttempt.count({
          where: {
            ...ranked(attempt.challengeId, now),
            score: { gt: attempt.score },
          },
        }))
      : null;
    return { ...snapshot, rank };
  }

  async act(id: string, userId: string, input: Record<string, unknown>) {
    const attempt = await this.owned(id, userId);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      !['advance', 'sync'].includes(String(input.type))
    )
      throw new BadRequestException(
        'Invalid challenge action. Challenge settings are fixed.',
      );
    if (input.revision !== attempt.revision)
      throw new ConflictException('Quiz changed. Refresh to continue.');
    const questions = attempt.challenge.questions as Question[];
    const now = Date.now();
    let state: QuizState;
    try {
      state = transition(attempt.state as QuizState, questions, input, now);
    } catch (cause) {
      throw new BadRequestException(
        cause instanceof Error ? cause.message : 'Invalid answer.',
      );
    }
    const score = questions.filter((q, index) =>
      correct(q, state.answers[index]),
    ).length;
    const saved = await this.db.challengeAttempt.updateMany({
      where: { id, revision: attempt.revision },
      data: {
        state,
        score,
        finishedAt: state.finish ? new Date(now) : null,
        revision: { increment: 1 },
      },
    });
    if (!saved.count)
      throw new ConflictException('Quiz changed. Refresh to continue.');
    return this.get(id, userId);
  }
}
