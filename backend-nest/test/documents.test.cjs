const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DocumentsService } = require('../dist/src/documents/documents.service');

function fixture() {
  const source = {
    id: 'source',
    userId: 'owner',
    name: 'Biology.pdf',
    original: new Uint8Array([1, 2]),
    pageCount: 5,
    schemePages: [1, 2],
    schemePdf: new Uint8Array([3]),
    isPublic: false,
    course: { name: 'Introduction to Biology', code: 'BIO 101' },
  };
  const rows = [source];
  const db = {
    document: {
      findFirst: async ({ where }) =>
        rows.find((row) =>
          Object.entries(where).every(([key, value]) => row[key] === value),
        ),
      findUniqueOrThrow: async ({ where }) =>
        rows.find((row) => row.id === where.id),
      update: async ({ where, data }) =>
        Object.assign(
          rows.find((row) => row.id === where.id),
          data,
        ),
      upsert: async ({ where, create }) => {
        const existing = rows.find(
          (row) =>
            row.userId === where.userId_sourceDocumentId.userId &&
            row.sourceDocumentId ===
              where.userId_sourceDocumentId.sourceDocumentId,
        );
        if (existing) return existing;
        const copy = { id: 'copy', isPublic: false, ...create };
        rows.push(copy);
        return copy;
      },
    },
  };
  return { service: new DocumentsService(db), source, rows };
}

test('only owners can publish; private PDFs cannot be discovered by ID or imported', async () => {
  const { service, source } = fixture();
  await assert.rejects(service.visibility(source.id, 'other', true), {
    status: 404,
  });
  await assert.rejects(service.published(source.id), { status: 404 });
  await assert.rejects(service.import(source.id, 'other'), { status: 404 });
  await assert.rejects(service.preview(source.id, null, 1, false), {
    status: 404,
  });
  await service.visibility(source.id, 'owner', true);
  assert.equal((await service.published(source.id)).id, source.id);
  await assert.rejects(service.owned(source.id, 'other'), { status: 404 });
});

test('imports are private, repeatable, preserve scheme pages and survive unpublishing', async () => {
  const { service, source, rows } = fixture();
  await service.visibility(source.id, 'owner', true);
  const copy = await service.import(source.id, 'reader');
  assert.equal(copy.userId, 'reader');
  assert.equal(copy.isPublic, false);
  assert.equal(copy.sourceDocumentId, source.id);
  assert.deepEqual(copy.schemePages, [1, 2]);
  assert.deepEqual(copy.original, source.original);
  assert.deepEqual(copy.schemePdf, source.schemePdf);
  assert.equal(copy.courseName, 'Introduction to Biology');
  assert.equal(copy.courseCode, 'BIO 101');
  assert.equal((await service.import(source.id, 'reader')).id, copy.id);
  assert.equal((await service.import(source.id, 'owner')).id, source.id);
  assert.equal(rows.length, 2);
  await service.visibility(source.id, 'owner', false);
  await assert.rejects(service.published(source.id), { status: 404 });
  assert.equal((await service.owned(copy.id, 'reader')).id, copy.id);
});

test('public search always restricts visibility, caps results and searches PDF and course names', async () => {
  let captured;
  const service = new DocumentsService({
    document: {
      findMany: async (input) => {
        captured = input;
        return [];
      },
    },
  });
  await service.search(' Biology ', 'last');
  assert.equal(captured.where.isPublic, true);
  assert.equal(captured.where.OR[0].name.contains, 'Biology');
  assert.equal(captured.where.OR[1].courseName.contains, 'Biology');
  assert.equal(captured.where.OR[2].courseCode.contains, 'Biology');
  assert.equal(captured.where.OR[3].course.name.contains, 'Biology');
  assert.equal(captured.take, 30);
  assert.deepEqual(captured.cursor, { id: 'last' });
  assert.equal(captured.select.original, undefined);
  assert.equal(captured.select.userId, undefined);
});
