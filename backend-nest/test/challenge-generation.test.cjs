require('dotenv/config');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { NestFactory } = require('@nestjs/core');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const { AppModule } = require('../dist/src/app.module');
const { PrismaService } = require('../dist/src/prisma.service');
const { AuthService } = require('../dist/src/auth/auth.service');

test(
  'live PDF generation and authenticated HTTP challenge flow',
  {
    skip: process.env.CHALLENGE_LIVE_AI !== '1',
    timeout: 150000,
  },
  async () => {
    const app = await NestFactory.create(AppModule, { logger: false });
    const db = app.get(PrismaService);
    let user;
    try {
      await app.listen(0, '127.0.0.1');
      const base = await app.getUrl();
      user = await db.user.create({
        data: {
          email: `${randomUUID()}@challenge-live.test`,
          passwordHash: 'test-only',
        },
      });
      const auth = await app.get(AuthService).createSession(db, user);
      const headers = {
        Authorization: `Bearer ${auth.accessToken}`,
        'Content-Type': 'application/json',
      };
      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      const page = pdf.addPage([612, 792]);
      page.drawText('Introductory algebra: equations and operations', {
        x: 40,
        y: 750,
        size: 18,
        font,
      });
      const lines = [
        'Adding the same quantity to both sides preserves equality.',
        'Subtracting the same quantity from both sides preserves equality.',
        'Multiplying both sides by the same nonzero number preserves equality.',
        'Dividing both sides by the same nonzero number preserves equality.',
        'Division by zero is undefined.',
        'The distributive property is a(b + c) = ab + ac.',
        'Like terms have the same variable and exponent.',
        'A coefficient is the numerical factor multiplying a variable.',
        'A constant term contains no variable.',
        'Substitution checks a solution by replacing the variable with its value.',
        'For x + 5 = 12, subtract 5 from each side to get x = 7.',
        'For 3x = 18, divide each side by 3 to get x = 6.',
        'For 2x + 4 = 14, subtract 4 then divide by 2 to get x = 5.',
        'For x/4 = 3, multiply by 4 to get x = 12.',
        'For 5x - 10 = 15, add 10 then divide by 5 to get x = 5.',
        'Combining 3x + 2x gives 5x.',
        'Expanding 2(x + 3) gives 2x + 6.',
        'Expanding -3(x - 2) gives -3x + 6.',
        'The additive identity is 0. The multiplicative identity is 1.',
        'The additive inverse of a is -a. A nonzero a has reciprocal 1/a.',
        'Multiplication precedes addition unless parentheses change the order.',
        'An equation states equality; an expression has no equality sign.',
        'x + 2 = x + 3 has no solution. x + 2 = x + 2 is true for every x.',
      ];
      lines.forEach((line, index) =>
        page.drawText(line, { x: 40, y: 710 - index * 26, size: 10, font }),
      );
      const document = await db.document.create({
        data: {
          userId: user.id,
          name: 'Algebra integration test.pdf',
          pageCount: 1,
          original: await pdf.save(),
          isPublic: true,
        },
      });
      assert.equal(
        (await fetch(`${base}/documents/${document.id}/challenge`)).status,
        200,
      );
      assert.equal(
        (
          await fetch(`${base}/documents/${document.id}/challenge/join`, {
            method: 'POST',
          })
        ).status,
        401,
      );
      const joined = await fetch(
        `${base}/documents/${document.id}/challenge/join`,
        { method: 'POST', headers },
      );
      const result = await joined.json();
      assert.equal(joined.status, 201, JSON.stringify(result));
      const response = await fetch(`${base}/challenge-attempts/${result.id}`, {
        headers,
      });
      let quiz = await response.json();
      assert.equal(response.status, 200);
      assert.equal(quiz.count, 20);
      assert.equal(quiz.started, true);
      assert.equal(quiz.seconds, 300);
      assert.equal(quiz.feedback, 'end');
      assert.ok(
        quiz.questions.every(
          (q) => q.choices.length === 4 && q.feedback === null,
        ),
      );
      const challenge = await db.weeklyChallenge.findFirstOrThrow({
        where: { documentId: document.id },
      });
      assert.equal(challenge.questions.length, 20);
      for (let index = 0; index < 20; index++) {
        const answered = await fetch(
          `${base}/challenge-attempts/${result.id}`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              type: 'advance',
              revision: quiz.revision,
              index,
              answer: challenge.questions[index].answer,
            }),
          },
        );
        quiz = await answered.json();
        assert.equal(answered.status, 201, JSON.stringify(quiz));
      }
      assert.equal(quiz.score.correct, 20);
      assert.equal(quiz.rank, 1);
      const summary = await (
        await fetch(`${base}/documents/${document.id}/challenge/mine`, {
          headers,
        })
      ).json();
      assert.equal(summary.leaderboard[0].name, 'You');
      assert.equal(summary.leaderboard[0].score, 20);
      assert.equal(summary.attempt.id, result.id);
      assert.equal(summary.attempt.finished, true);
    } finally {
      if (user) await db.user.delete({ where: { id: user.id } });
      await app.close();
    }
  },
);
