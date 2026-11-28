CREATE TABLE "CourseChat" (
  "id" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "summary" TEXT NOT NULL DEFAULT '',
  "summarizedThrough" INTEGER NOT NULL DEFAULT 0,
  "busyUntil" TIMESTAMP(3),
  CONSTRAINT "CourseChat_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CourseChat_courseId_key" ON "CourseChat"("courseId");
ALTER TABLE "CourseChat" ADD CONSTRAINT "CourseChat_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "ChatMessage" (
  "id" SERIAL NOT NULL,
  "chatId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "pages" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ChatMessage_chatId_id_idx" ON "ChatMessage"("chatId", "id");
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "CourseChat"("id") ON DELETE CASCADE ON UPDATE CASCADE;
