DROP INDEX "CourseChat_courseId_key";
ALTER TABLE "CourseChat" ADD COLUMN "title" TEXT NOT NULL DEFAULT 'New conversation',
ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "CourseChat" AS chat SET "title" = LEFT(message."text", 80)
FROM (SELECT DISTINCT ON ("chatId") "chatId", "text" FROM "ChatMessage" WHERE "role" = 'user' ORDER BY "chatId", "id") AS message
WHERE message."chatId" = chat."id";
CREATE INDEX "CourseChat_courseId_updatedAt_id_idx" ON "CourseChat"("courseId", "updatedAt", "id");
