CREATE TABLE "WeeklyChallenge" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "questions" JSONB NOT NULL DEFAULT '[]',
  "generatingUntil" TIMESTAMP(3),
  CONSTRAINT "WeeklyChallenge_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ChallengeAttempt" (
  "id" TEXT NOT NULL,
  "challengeId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "state" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "score" INTEGER NOT NULL DEFAULT 0,
  "deadline" TIMESTAMP(3) NOT NULL,
  "finishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChallengeAttempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChallengeAttempt_score_check" CHECK ("score" BETWEEN 0 AND 20)
);
CREATE UNIQUE INDEX "WeeklyChallenge_documentId_startsAt_key" ON "WeeklyChallenge"("documentId", "startsAt");
CREATE UNIQUE INDEX "ChallengeAttempt_challengeId_userId_key" ON "ChallengeAttempt"("challengeId", "userId");
CREATE INDEX "ChallengeAttempt_challengeId_score_idx" ON "ChallengeAttempt"("challengeId", "score" DESC);
CREATE INDEX "ChallengeAttempt_userId_idx" ON "ChallengeAttempt"("userId");
ALTER TABLE "WeeklyChallenge" ADD CONSTRAINT "WeeklyChallenge_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChallengeAttempt" ADD CONSTRAINT "ChallengeAttempt_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "WeeklyChallenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChallengeAttempt" ADD CONSTRAINT "ChallengeAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
