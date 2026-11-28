ALTER TABLE "Lecture" ADD COLUMN "courseId" TEXT;
CREATE INDEX "Lecture_courseId_createdAt_idx" ON "Lecture"("courseId", "createdAt");
ALTER TABLE "Lecture" ADD CONSTRAINT "Lecture_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
