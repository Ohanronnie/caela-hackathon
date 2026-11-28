import {
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  Post,
  BadRequestException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsString,
  Length,
  IsOptional,
  IsArray,
  IsInt,
  ArrayMaxSize,
  ArrayMinSize,
} from 'class-validator';
import { DocumentsService } from '../documents/documents.service';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma.service';
import { Prisma } from '../generated/prisma/client';
import { FileInterceptor } from '@nestjs/platform-express';

class CreateCourseDto {
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  schemePages?: number[];
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 120)
  name!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.trim().replace(/\s+/g, ' ').toUpperCase()
      : value,
  )
  @IsString()
  @Length(1, 30)
  code!: string;
}

const fields = {
  id: true,
  name: true,
  code: true,
  createdAt: true,
  document: {
    select: { id: true, name: true, pageCount: true, schemePages: true },
  },
} as const;

@Controller('courses')
export class CoursesController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: PrismaService,
    private readonly documents: DocumentsService,
  ) {}

  @Get()
  async list(@Headers('authorization') header?: string) {
    const { userId } = await this.auth.authenticate(header);
    return this.db.course.findMany({
      where: { userId },
      select: fields,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 20 * 1024 * 1024, files: 1 },
    }),
  )
  async create(
    @Body() input: CreateCourseDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Headers('authorization') header?: string,
  ) {
    const { userId } = await this.auth.authenticate(header);
    if (!!file !== !!input.schemePages)
      throw new BadRequestException(
        'Attach a PDF and select its scheme-of-work pages.',
      );
    const document = file ? await this.documents.prepare(file) : null;
    const scheme = document
      ? await this.documents.extract(
          document.original,
          input.schemePages!,
          document.pageCount,
        )
      : null;
    try {
      return await this.db.$transaction(async (tx) => {
        const course = await tx.course.create({
          data: { name: input.name, code: input.code, userId },
        });
        if (document && scheme) {
          await tx.document.create({
            data: { courseId: course.id, userId, ...document, ...scheme },
          });
        }
        return tx.course.findUniqueOrThrow({
          where: { id: course.id },
          select: fields,
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException(
          'You already have a course with this code.',
        );
      throw error;
    }
  }
}
