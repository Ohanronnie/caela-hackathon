import {
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Query,
  Res,
  StreamableFile,
  NotFoundException,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthService } from '../auth/auth.service';
import { DocumentsService } from './documents.service';

@Controller('documents')
export class DocumentsController {
  constructor(
    private readonly auth: AuthService,
    private readonly documents: DocumentsService,
  ) {}

  @Get(':id/pages/:page')
  async preview(
    @Param('id') id: string,
    @Param('page', ParseIntPipe) page: number,
    @Query('large') large: string,
    @Headers('authorization') header: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { userId } = await this.auth.authenticate(header);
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
  async original(
    @Param('id') id: string,
    @Headers('authorization') header?: string,
  ) {
    const { userId } = await this.auth.authenticate(header);
    const document = await this.documents.owned(id, userId);
    return new StreamableFile(Buffer.from(document.original), {
      type: 'application/pdf',
      disposition: 'inline; filename="course.pdf"',
    });
  }

  @Get(':id/scheme')
  async scheme(
    @Param('id') id: string,
    @Headers('authorization') header?: string,
  ) {
    const { userId } = await this.auth.authenticate(header);
    const document = await this.documents.owned(id, userId);
    if (!document.schemePdf)
      throw new NotFoundException('Scheme of work has not been selected.');
    return new StreamableFile(Buffer.from(document.schemePdf), {
      type: 'application/pdf',
      disposition: 'inline; filename="scheme-of-work.pdf"',
    });
  }
}
