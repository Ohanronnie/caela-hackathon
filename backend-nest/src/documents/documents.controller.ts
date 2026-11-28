import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Res,
  StreamableFile,
  NotFoundException,
  Body,
  Patch,
  Post,
} from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import type { Response } from 'express';
import { CurrentUserId, Public } from '../auth/auth.decorators';
import { DocumentsService } from './documents.service';

class VisibilityDto {
  @IsBoolean()
  isPublic!: boolean;
}

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(@CurrentUserId() userId: string) {
    return this.documents.list(userId);
  }

  @Public()
  @Get('public')
  search(@Query('q') query = '', @Query('cursor') cursor?: string) {
    return this.documents.search(query, cursor);
  }

  @Get(':id')
  async detail(@Param('id') id: string, @CurrentUserId() userId: string) {
    return this.documents.detail(id, userId);
  }

  @Public()
  @Get('public/:id')
  async publicDetail(@Param('id') id: string) {
    return this.documents.detail(id, null);
  }

  @Patch(':id/visibility')
  visibility(
    @Param('id') id: string,
    @CurrentUserId() userId: string,
    @Body() input: VisibilityDto,
  ) {
    return this.documents.visibility(id, userId, input.isPublic);
  }

  @Post(':id/import')
  import(@Param('id') id: string, @CurrentUserId() userId: string) {
    return this.documents.import(id, userId);
  }

  @Public()
  @Get('public/:id/pages/:page')
  async publicPreview(
    @Param('id') id: string,
    @Param('page', ParseIntPipe) page: number,
    @Query('large') large: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const png = await this.documents.preview(id, null, page, large === 'true');
    response.setHeader('Cache-Control', 'no-store');
    return new StreamableFile(png, { type: 'image/png' });
  }

  @Public()
  @Get('public/:id/pdf')
  async publicPdf(
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const document = await this.documents.published(id);
    response.setHeader('Cache-Control', 'no-store');
    return new StreamableFile(Buffer.from(document.original), {
      type: 'application/pdf',
      disposition: 'inline; filename="document.pdf"',
    });
  }

  @Get(':id/pages/:page')
  async preview(
    @Param('id') id: string,
    @Param('page', ParseIntPipe) page: number,
    @Query('large') large: string,
    @CurrentUserId() userId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const png = await this.documents.preview(
      id,
      userId,
      page,
      large === 'true',
    );
    response.setHeader('Cache-Control', 'private, max-age=3600');
    return new StreamableFile(png, { type: 'image/png' });
  }

  @Get(':id/pdf')
  async original(@Param('id') id: string, @CurrentUserId() userId: string) {
    const document = await this.documents.owned(id, userId);
    return new StreamableFile(Buffer.from(document.original), {
      type: 'application/pdf',
      disposition: 'inline; filename="course.pdf"',
    });
  }

  @Get(':id/scheme')
  async scheme(@Param('id') id: string, @CurrentUserId() userId: string) {
    const document = await this.documents.owned(id, userId);
    if (!document.schemePdf)
      throw new NotFoundException('Scheme of work has not been selected.');
    return new StreamableFile(Buffer.from(document.schemePdf), {
      type: 'application/pdf',
      disposition: 'inline; filename="scheme-of-work.pdf"',
    });
  }
}
