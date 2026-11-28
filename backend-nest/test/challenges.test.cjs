require('dotenv/config');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaService } = require('../dist/src/prisma.service');
const { DocumentsService } = require('../dist/src/documents/documents.service');
const {
  ChallengesService,
  weeklyWindow,
} = require('../dist/src/courses/challenges.service');

const questions = Array.from({ length: 20 }, (_, index) => ({
  prompt: `What is ${index} + 1?`,
  choices: [String(index + 1), '-1', '-2', '-3'],
  answer: String(index + 1),
  acceptedAnswers: [],
  explanation: 'Add one.',
  pages: [1],
}));

test('weekly windows reset on Monday at midnight UTC, across year boundaries', () => {
  for (const [time, start, end] of [
    ['2026-11-29T23:59:59Z', '2026-11-23', '2026-11-30'],
    ['2026-11-30T00:00:00Z', '2026-11-30', '2026-12-07'],
    ['2027-01-01T12:00:00Z', '2026-12-28', '2027-01-04'],
  ]) {
    const window = weeklyWindow(Date.parse(time));
    assert.equal(window.startsAt.toISOString(), `${start}T00:00:00.000Z`);
    assert.equal(window.endsAt.toISOString(), `${end}T00:00:00.000Z`);
  }
});

test('real database: shared questions, one attempt, fixed settings, scoring, expiry and visibility', async (t) => {
  const db = new PrismaService();
  await db.$connect();
  const users = [];
  try {
    for (let index = 0; index < 4; index++)
      users.push(
        await db.user.create({
          data: {
            email: `${randomUUID()}@challenge.test`,
            passwordHash: 'test-only',
          },
        }),
      );
    const owner = users[0].id;
    const document = await db.document.create({
      data: {
        userId: owner,
        name: 'Challenge test.pdf',
        original: new Uint8Array([1]),
        pageCount: 1,
        isPublic: true,
      },
    });
    const documents = new DocumentsService(db);
    let generated = 0;
    const generator = {
      generate: async () => {
        generated++;
        await new Promise((resolve) => setTimeout(resolve, 30));
        return questions;
      },
    };
    const service = new ChallengesService(db, documents, generator);

    await t.test(
      'only one shared generation wins concurrent first joins',
      async () => {
        const results = await Promise.allSettled([
          service.join(document.id, users[1].id),
          service.join(document.id, users[2].id),
        ]);
        assert.ok(results.some((result) => result.status === 'fulfilled'));
        for (const result of results)
          if (result.status === 'rejected')
            assert.equal(result.reason.status, 409);
        assert.equal(generated, 1);
      },
    );
    const first = await service.join(document.id, users[1].id);
    const second = await service.join(document.id, users[2].id);

    await t.test(
      'duplicate joins resume the same attempt and deadline, including concurrent requests',
      async () => {
        const initial = await service.get(first.id, users[1].id);
        const results = await Promise.all(
          Array.from({ length: 8 }, () =>
            service.join(document.id, users[1].id),
          ),
        );
        assert.ok(results.every((result) => result.id === first.id));
        assert.equal(
          (await service.get(first.id, users[1].id)).deadline,
          initial.deadline,
        );
        assert.equal(initial.count, 20);
        assert.equal(initial.seconds, 300);
        assert.equal(initial.feedback, 'end');
        assert.equal(initial.started, true);
        assert.ok(initial.questions.every((q) => q.feedback === null));
        assert.deepEqual(
          initial.questions,
          (await service.get(second.id, users[2].id)).questions,
        );
        await assert.rejects(service.get(first.id, users[2].id), {
          status: 404,
        });
        await assert.rejects(
          service.act(first.id, users[1].id, {
            type: 'start',
            revision: 0,
            count: 1,
            seconds: 0,
            feedback: 'each',
          }),
          { status: 400 },
        );
      },
    );

    await t.test(
      'answers are atomic, hide feedback until completion, and produce real tied rankings',
      async () => {
        const action = { type: 'advance', revision: 0, index: 0, answer: '1' };
        const race = await Promise.allSettled([
          service.act(first.id, users[1].id, action),
          service.act(first.id, users[1].id, action),
        ]);
        assert.equal(
          race.filter((result) => result.status === 'fulfilled').length,
          1,
        );
        assert.equal(
          race.find((result) => result.status === 'rejected').reason.status,
          409,
        );
        let quiz = await service.get(first.id, users[1].id);
        assert.ok(quiz.questions.every((q) => !q.feedback));
        for (let index = 1; index < 20; index++)
          quiz = await service.act(first.id, users[1].id, {
            type: 'advance',
            revision: quiz.revision,
            index,
            answer: String(index + 1),
          });
        assert.equal(quiz.score.correct, 20);
        assert.equal(quiz.rank, 1);
        assert.ok(quiz.questions.every((q) => q.feedback.correct));
        let other = await service.get(second.id, users[2].id);
        for (let index = 0; index < 20; index++)
          other = await service.act(second.id, users[2].id, {
            type: 'advance',
            revision: other.revision,
            index,
            answer: String(index + 1),
          });
        const summary = await service.summary(document.id, users[1].id);
        assert.deepEqual(
          summary.leaderboard.map((row) => row.rank),
          [1, 1],
        );
        assert.equal(summary.attempt.score, 20);
        assert.ok(summary.leaderboard.some((row) => row.name === 'You'));
        assert.ok(
          !JSON.stringify(await service.summary(document.id)).includes(
            '@challenge.test',
          ),
        );
        assert.equal(
          (await service.join(document.id, users[1].id)).id,
          first.id,
        );
      },
    );

    await t.test(
      'expired abandoned attempts are ranked and cannot accept late answers',
      async () => {
        const third = await service.join(document.id, users[3].id);
        const stored = await db.challengeAttempt.findUniqueOrThrow({
          where: { id: third.id },
        });
        const expired = Date.now() - 1000;
        await db.challengeAttempt.update({
          where: { id: third.id },
          data: {
            deadline: new Date(expired),
            state: { ...stored.state, deadline: expired },
          },
        });
        const quiz = await service.act(third.id, users[3].id, {
          type: 'advance',
          revision: 0,
          index: 0,
          answer: '1',
        });
        assert.equal(quiz.finish, 'expired');
        assert.equal(quiz.score.correct, 0);
        assert.equal(quiz.score.unanswered, 20);
        assert.equal(quiz.rank, 3);
        assert.equal((await service.summary(document.id)).participants, 3);
      },
    );

    await t.test(
      'imported copies share the source challenge and private PDFs block all access',
      async () => {
        const copy = await documents.import(document.id, users[1].id);
        assert.equal(
          (await documents.detail(copy.id, users[1].id)).challengeDocumentId,
          document.id,
        );
        const privateDoc = await documents.visibility(
          document.id,
          owner,
          false,
        );
        assert.equal(privateDoc.challengeDocumentId, null);
        assert.equal(
          (await documents.detail(copy.id, users[1].id)).challengeDocumentId,
          null,
        );
        await assert.rejects(service.summary(document.id), { status: 404 });
        await assert.rejects(service.join(document.id, owner), { status: 404 });
        await assert.rejects(service.get(first.id, users[1].id), {
          status: 404,
        });
        await assert.rejects(
          service.act(first.id, users[1].id, { type: 'sync', revision: 20 }),
          { status: 404 },
        );
        const published = await documents.visibility(document.id, owner, true);
        assert.equal(published.challengeDocumentId, document.id);
      },
    );

    await t.test(
      'generation failures do not consume an attempt and can be retried',
      async () => {
        const broken = await db.document.create({
          data: {
            userId: owner,
            name: 'Failure test.pdf',
            original: new Uint8Array([1]),
            pageCount: 1,
            isPublic: true,
          },
        });
        const failing = new ChallengesService(db, documents, {
          generate: async () => {
            throw new Error('Test generation failure');
          },
        });
        await assert.rejects(failing.join(broken.id, owner), { status: 503 });
        const pending = await db.weeklyChallenge.findFirstOrThrow({
          where: { documentId: broken.id },
        });
        assert.equal(pending.generatingUntil, null);
        assert.equal(
          await db.challengeAttempt.count({
            where: { challengeId: pending.id },
          }),
          0,
        );
        assert.ok((await service.join(broken.id, owner)).id);
      },
    );
  } finally {
    await db.user.deleteMany({
      where: { id: { in: users.map((user) => user.id) } },
    });
    await db.$disconnect();
  }
});
