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

@Injectable()
export class DocumentsService {
  constructor(private readonly db: PrismaService) {}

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

  async preview(id: string, userId: string, page: number, large: boolean) {
    const document = await this.owned(id, userId);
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
