import {
  ConflictException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUserId } from '../auth/auth.decorators';
import { PrismaService } from '../prisma.service';
import { IsInt, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { LectureNotesService } from './lecture-notes.service';

class CreateLectureInput {
  @IsUUID()
  courseId!: string;
}

class SaveLectureInput {
  @IsString()
  @MaxLength(500000)
  transcript!: string;

  @IsInt()
  @Min(0)
  @Max(7200000)
  durationMs!: number;
}

@Controller('lectures')
export class LecturesController {
  constructor(
    private readonly db: PrismaService,
    private readonly notes: LectureNotesService,
  ) {}
  private readonly processing = new Map<string, Promise<unknown>>();

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() input: CreateLectureInput,
  ) {
    const course = await this.db.course.findFirst({
      where: { id: input.courseId, userId },
    });
    if (!course) throw new NotFoundException('Course not found.');
    return this.db.lecture.create({ data: { userId, courseId: course.id } });
  }

  @Patch(':id')
  async save(
    @CurrentUserId() userId: string,
    @Param('id') id: string,
    @Body() input: SaveLectureInput,
  ) {
    await this.get(userId, id);
    const saved = await this.db.lecture.updateMany({
      where: {
        id,
        userId,
        endedAt: null,
        durationMs: { lte: input.durationMs },
        OR: [{ streamLease: null }, { streamLease: { lt: new Date() } }],
      },
      data: {
        transcript: input.transcript,
        durationMs: input.durationMs,
        streamLease: null,
      },
    });
    if (!saved.count)
      throw new ConflictException(
        'This lecture has ended or a newer recording has already been saved.',
      );
    return this.get(userId, id);
  }

  @Post(':id/notes')
  async updateNotes(@CurrentUserId() userId: string, @Param('id') id: string) {
    await this.get(userId, id);
    let pending = this.processing.get(id);
    if (!pending) {
      pending = this.notes.process(id);
      this.processing.set(id, pending);
    }
    try {
      await pending;
    } finally {
      if (this.processing.get(id) === pending) this.processing.delete(id);
    }
    return this.get(userId, id);
  }

  @Get()
  async list(@CurrentUserId() userId: string) {
    return this.db.lecture.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        createdAt: true,
        endedAt: true,
        durationMs: true,
        course: { select: { id: true, name: true, code: true } },
      },
    });
  }

  @Get(':id')
  async get(@CurrentUserId() userId: string, @Param('id') id: string) {
    const lecture = await this.db.lecture.findFirst({
      where: { id, userId },
      omit: { streamLease: true },
    });
    if (!lecture) throw new NotFoundException('Lecture not found.');
    return lecture;
  }

  @Post(':id/end')
  async end(@CurrentUserId() userId: string, @Param('id') id: string) {
    const lecture = await this.get(userId, id);
    const saved = await this.db.lecture.updateMany({
      where: {
        id: lecture.id,
        OR: [{ streamLease: null }, { streamLease: { lt: new Date() } }],
      },
      data: { endedAt: new Date(), streamLease: null },
    });
    if (!saved.count)
      throw new ConflictException(
        'Recording is still finishing. Try again shortly.',
      );
    return this.get(userId, id);
  }
}
