CREATE TABLE "Quiz" (
  "id" TEXT NOT NULL,
  "chatId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "questions" JSONB NOT NULL,
  "state" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Quiz_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Quiz_chatId_idx" ON "Quiz"("chatId");
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "CourseChat"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatMessage" ADD COLUMN "quizId" TEXT;
CREATE UNIQUE INDEX "ChatMessage_quizId_key" ON "ChatMessage"("quizId");
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "Quiz"("id") ON DELETE SET NULL ON UPDATE CASCADE;
