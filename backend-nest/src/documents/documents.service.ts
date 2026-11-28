import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PDFDocument } from 'pdf-lib';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { PrismaService } from '../prisma.service';

const execute = promisify(execFile);
export const documentFields = {
  id: true,
  name: true,
  pageCount: true,
  schemePages: true,
  isPublic: true,
  sourceDocumentId: true,
  courseName: true,
  courseCode: true,
  course: { select: { name: true, code: true } },
} as const;

@Injectable()
export class DocumentsService {
  constructor(private readonly db: PrismaService) {}

  list(userId: string) {
    return this.db.document.findMany({
      where: { userId },
      select: documentFields,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  async detail(id: string, userId: string | null) {
    const document = await this.db.document.findFirst({
      where: userId === null ? { id, isPublic: true } : { id, userId },
      select: documentFields,
    });
    if (!document) throw new NotFoundException('Document not found.');
    let source = document;
    const visited = new Set<string>();
    while (source.sourceDocumentId && !visited.has(source.id)) {
      visited.add(source.id);
      const parent = await this.db.document.findFirst({
        where: { id: source.sourceDocumentId },
        select: documentFields,
      });
      if (!parent) return { ...document, challengeDocumentId: null };
      source = parent;
    }
    return {
      ...document,
      challengeDocumentId:
        source.isPublic && !visited.has(source.id) ? source.id : null,
    };
  }

  search(query: string, cursor?: string) {
    const term = query.trim().slice(0, 120);
    return this.db.document.findMany({
      where: {
        isPublic: true,
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: 'insensitive' as const } },
                {
                  courseName: { contains: term, mode: 'insensitive' as const },
                },
                {
                  courseCode: { contains: term, mode: 'insensitive' as const },
                },
                {
                  course: {
                    name: { contains: term, mode: 'insensitive' as const },
                  },
                },
                {
                  course: {
                    code: { contains: term, mode: 'insensitive' as const },
                  },
                },
              ],
            }
          : {}),
      },
      select: documentFields,
      take: 30,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  async published(id: string) {
    const document = await this.db.document.findFirst({
      where: { id, isPublic: true },
      include: { course: { select: { name: true, code: true } } },
    });
    if (!document) throw new NotFoundException('Public document not found.');
    return document;
  }

  async visibility(id: string, userId: string, isPublic: boolean) {
    await this.owned(id, userId);
    await this.db.document.update({
      where: { id },
      data: { isPublic },
      select: documentFields,
    });
    return this.detail(id, userId);
  }

  async import(id: string, userId: string) {
    const source = await this.published(id);
    if (source.userId === userId)
      return this.db.document.findUniqueOrThrow({
        where: { id },
        select: documentFields,
      });
    return this.db.document.upsert({
      where: { userId_sourceDocumentId: { userId, sourceDocumentId: id } },
      update: {},
      create: {
        userId,
        sourceDocumentId: id,
        name: source.name,
        original: source.original,
        pageCount: source.pageCount,
        schemePages: source.schemePages,
        schemePdf: source.schemePdf,
        courseName: source.course?.name ?? source.courseName,
        courseCode: source.course?.code ?? source.courseCode,
      },
      select: documentFields,
    });
  }

  async prepare(file?: Express.Multer.File) {
    if (!file || !file.buffer.subarray(0, 1024).includes(Buffer.from('%PDF-')))
      throw new BadRequestException('Choose a PDF document.');
    let pdf: PDFDocument;
    try {
      pdf = await PDFDocument.load(file.buffer);
    } catch {
      throw new BadRequestException(
        'This PDF cannot be opened. Choose an unencrypted PDF.',
      );
    }
    const pageCount = pdf.getPageCount();
    if (pageCount < 1 || pageCount > 500)
      throw new BadRequestException('Choose a PDF with 1–500 pages.');
    return {
      name: file.originalname.slice(0, 255),
      original: new Uint8Array(file.buffer),
      pageCount,
    };
  }

  async owned(id: string, userId: string) {
    const document = await this.db.document.findFirst({
      where: { id, userId },
    });
    if (!document) throw new NotFoundException('Document not found.');
    return document;
  }

  async extract(original: Uint8Array, pages: number[], pageCount: number) {
    if (
      !pages.length ||
      pages.length > 20 ||
      new Set(pages).size !== pages.length ||
      pages.some(
        (page) => !Number.isInteger(page) || page < 1 || page > pageCount,
      )
    )
      throw new BadRequestException('Select 1–20 valid scheme-of-work pages.');
    const source = await PDFDocument.load(original);
    const scheme = await PDFDocument.create();
    const sorted = [...pages].sort((a, b) => a - b);
    for (const page of await scheme.copyPages(
      source,
      sorted.map((page) => page - 1),
    ))
      scheme.addPage(page);
    return {
      schemePages: sorted,
      schemePdf: new Uint8Array(await scheme.save()),
    };
  }

  async preview(
    id: string,
    userId: string | null,
    page: number,
    large: boolean,
  ) {
    const document =
      userId === null ? await this.published(id) : await this.owned(id, userId);
    if (page < 1 || page > document.pageCount)
      throw new BadRequestException('Page is outside this document.');
    const directory = await mkdtemp(join(tmpdir(), 'caela-preview-'));
    try {
      const input = join(directory, 'document.pdf');
      const output = join(directory, 'page');
      await writeFile(input, document.original);
      await execute(
        'pdftoppm',
        [
          '-f',
          String(page),
          '-l',
          String(page),
          '-singlefile',
          '-scale-to',
          large ? '1600' : '480',
          '-png',
          input,
          output,
        ],
        { timeout: 30000, maxBuffer: 1024 * 1024 },
      );
      return await readFile(`${output}.png`);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
