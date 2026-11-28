ALTER TABLE "Document" ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "sourceDocumentId" TEXT;
CREATE INDEX "Document_isPublic_createdAt_id_idx" ON "Document"("isPublic", "createdAt", "id");
CREATE UNIQUE INDEX "Document_userId_sourceDocumentId_key" ON "Document"("userId", "sourceDocumentId");
