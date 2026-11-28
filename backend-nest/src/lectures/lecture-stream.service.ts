import {
  HttpException,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import {
  GoogleGenAI,
  Modality,
  AudioTranscriptionConfigMode,
  type Session,
} from '@google/genai';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import type { Server } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma.service';
import { LectureNotesService } from './lecture-notes.service';

const sampleBytesPerMs = 32; // 16 kHz, mono, signed 16-bit little endian.
const drainMs = 8000;

const bytes = (data: RawData): Buffer =>
  Array.isArray(data)
    ? Buffer.concat(data)
    : Buffer.isBuffer(data)
      ? data
      : Buffer.from(data);

@Injectable()
export class LectureStreamService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(LectureStreamService.name);
  private readonly server = new WebSocketServer({
    noServer: true,
    maxPayload: 32768,
    perMessageDeflate: false,
  });
  private readonly activeUsers = new Set<string>();
  private readonly activeSessions = new Map<
    string,
    { lectureId: () => string | undefined; stop: () => Promise<void> }
  >();
  private readonly stopping = new Set<() => Promise<void>>();

  constructor(
    private readonly adapter: HttpAdapterHost,
    private readonly auth: AuthService,
    private readonly db: PrismaService,
    private readonly notes: LectureNotesService,
  ) {}

  onApplicationBootstrap() {
    const http = this.adapter.httpAdapter.getHttpServer() as Server;
    http.on('upgrade', (request, socket, head) => {
      const path = request.url?.split('?')[0];
      if (
        path !== '/lectures/stream' &&
        path !== '/lectures/transcribe-stream'
      ) {
        socket.destroy();
        return;
      }
      if (this.server.clients.size >= 100) {
        socket.destroy();
        return;
      }
      this.server.handleUpgrade(request, socket, head, (client) =>
        this.accept(client, path === '/lectures/transcribe-stream'),
      );
    });
  }

  async onModuleDestroy() {
    await Promise.allSettled([...this.stopping].map((stop) => stop()));
    this.server.close();
  }

  private accept(client: WebSocket, transcriptionOnly = false) {
    let initializing = false;
    let userId: string | undefined;
    let id: string | undefined;
    let lease: Date | undefined;
    let transcript = '';
    let baseDuration = 0;
    let receivedBytes = 0;
    let startedAt = Date.now();
    let lastAudioAt = Date.now();
    let silenceMs = 0;
    let lastFlushAt = Date.now();
    let pendingTranscript = false;
    let upstream: Session | undefined;
    let upstreamExpectedClose = () => {};
    let ready = false;
    let rotating = false;
    let rotation: Promise<void> | undefined;
    let queued: Buffer[] = [];
    let queuedBytes = 0;
    let writes = Promise.resolve();
    let processing: Promise<void> | undefined;
    let lastProcessedAt = Date.now();
    let ending: Promise<void> | undefined;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let flush: ReturnType<typeof setInterval> | undefined;
    let rollover: ReturnType<typeof setInterval> | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const send = (event: object) => {
      if (
        client.readyState === WebSocket.OPEN &&
        client.bufferedAmount < 512000
      )
        client.send(JSON.stringify(event));
    };
    const durationMs = () =>
      baseDuration + Math.floor(receivedBytes / sampleBytesPerMs);
    const drainTranscript = async () => {
      const deadline = Date.now() + 15000;
      await sleep(drainMs);
      while (pendingTranscript && Date.now() < deadline) await sleep(250);
      if (pendingTranscript)
        send({
          type: 'warning',
          message:
            'Gemini did not finalize the last speech segment. Keep the local audio recording for recovery.',
        });
    };
    const persist = () => {
      writes = writes.then(async () => {
        if (!id || !lease) return;
        const next = new Date(Date.now() + 120000);
        const saved = await this.db.lecture.updateMany({
          where: { id, streamLease: lease },
          data: { transcript, durationMs: durationMs(), streamLease: next },
        });
        if (!saved.count) throw new Error('Lecture lease lost.');
        lease = next;
      });
      return writes;
    };
    const processNotes = () => {
      if (transcriptionOnly || processing || !id) return processing;
      processing = (async () => {
        await writes;
        send({ type: 'processing', active: true });
        const result = await this.notes.process(id);
        if (result) {
          lastProcessedAt = Date.now();
          send({
            type: 'notes',
            notes: result.notes,
            equations: result.equations,
          });
        }
      })()
        .catch(() => {
          send({
            type: 'warning',
            message:
              'Notes could not update. They will retry on the next update.',
          });
        })
        .finally(() => {
          processing = undefined;
          send({ type: 'processing', active: false });
        });
      return processing;
    };
    const finish = (mode: 'pause' | 'stop', drain = true): Promise<void> => {
      if (ending) return ending;
      // Set the guard before the asynchronous cleanup starts (including websocket close events).
      ending = Promise.resolve()
        .then(async () => {
          ready = false;
          clearTimeout(authDeadline);
          clearTimeout(expiry);
          clearInterval(heartbeat);
          clearInterval(flush);
          clearInterval(rollover);
          await rotation;
          upstreamExpectedClose();
          if (upstream) {
            try {
              upstream.sendRealtimeInput({ audioStreamEnd: true });
              if (drain) await drainTranscript();
            } catch {
              /* A broken upstream can still leave a saved partial transcript. */
            }
            upstream.close();
          }
          await persist();
          await processing;
          await processNotes();
          if (id && lease) {
            await this.db.lecture.updateMany({
              where: { id, streamLease: lease },
              data: {
                streamLease: null,
                ...(mode === 'stop' ? { endedAt: new Date() } : {}),
              },
            });
          }
          send({
            type: mode === 'stop' ? 'ended' : 'paused',
            transcript,
            durationMs: durationMs(),
          });
        })
        .catch(() => {
          send({
            type: 'error',
            message:
              'Could not save the complete lecture. Your local audio recording is still available.',
          });
        })
        .finally(() => {
          if (userId) {
            this.activeUsers.delete(userId);
            if (this.activeSessions.get(userId)?.stop === stopForShutdown)
              this.activeSessions.delete(userId);
          }
          this.stopping.delete(stopForShutdown);
          client.close();
          const closeDeadline = setTimeout(() => client.terminate(), 1000);
          closeDeadline.unref();
        });
      return ending;
    };
    const fail = (message: string) => {
      if (ending) return;
      send({ type: 'error', message });
      void finish('pause', false);
    };
    const stopForShutdown = () => finish('pause');
    this.stopping.add(stopForShutdown);
    const authDeadline = setTimeout(
      () => fail('Sign in to start transcription.'),
      10000,
    );

    const connect = async () => {
      let expectedClose = false;
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { apiVersion: 'v1beta', timeout: 15000 },
      });
      const session = await ai.live.connect({
        model: 'gemini-3.5-transcribe-live',
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            mode: AudioTranscriptionConfigMode.VERBATIM,
          },
        },
        callbacks: {
          onmessage: (message) => {
            const content = message.serverContent;
            if (content?.interimInputTranscription?.text) {
              pendingTranscript = true;
              send({
                type: 'interim',
                text: content.interimInputTranscription.text,
              });
            }
            if (content?.inputTranscription?.text) {
              pendingTranscript = false;
              transcript = [transcript, content.inputTranscription.text.trim()]
                .filter(Boolean)
                .join('\n\n');
              void persist()
                .then(() => {
                  send({
                    type: 'transcript',
                    transcript,
                    durationMs: durationMs(),
                  });
                  if (Date.now() - lastProcessedAt >= 15000)
                    void processNotes();
                })
                .catch(() =>
                  fail('Could not save the transcript. Recording has paused.'),
                );
            }
            if (message.goAway && !rotating && !ending) void rotate();
          },
          onerror: () => {
            if (!expectedClose)
              fail(
                'Gemini transcription was interrupted. Tap Resume to reconnect.',
              );
          },
          onclose: () => {
            if (!expectedClose)
              fail('Transcription disconnected. Tap Resume to reconnect.');
          },
        },
      });
      if (ending && !rotating) {
        session.close();
        return;
      }
      upstreamExpectedClose = () => {
        expectedClose = true;
      };
      upstream = session;
    };
    const sendAudio = (data: Buffer) =>
      upstream!.sendRealtimeInput({
        audio: {
          data: data.toString('base64'),
          mimeType: 'audio/pcm;rate=16000',
        },
      });
    const rotate = () => {
      if (rotating || ending || !upstream) return;
      rotating = true;
      rotation = (async () => {
        send({ type: 'reconnecting' });
        try {
          upstreamExpectedClose();
          upstream.sendRealtimeInput({ audioStreamEnd: true });
          await drainTranscript();
          upstream.close();
          await connect();
          for (const data of queued) sendAudio(data);
          queued = [];
          queuedBytes = 0;
          rotating = false;
          send({ type: 'connected' });
        } catch {
          fail('Could not reconnect transcription. Tap Resume to try again.');
        }
      })();
      return rotation;
    };

    const start = async (data: RawData) => {
      try {
        const input: unknown = JSON.parse(bytes(data).toString());
        if (
          !input ||
          typeof input !== 'object' ||
          !('type' in input) ||
          input.type !== 'start' ||
          !('token' in input) ||
          typeof input.token !== 'string'
        )
          throw new Error('Invalid start message.');
        const auth = await this.auth.authenticate(input.token);
        if (ending) return;
        const active = this.activeSessions.get(auth.userId);
        if (
          active &&
          'lectureId' in input &&
          typeof input.lectureId === 'string'
        ) {
          const ownedLecture = await this.db.lecture.findFirst({
            where: {
              id: input.lectureId,
              userId: auth.userId,
              endedAt: null,
            },
          });
          if (!ownedLecture || active.lectureId() !== input.lectureId) {
            fail('This lecture cannot be resumed.');
            return;
          }
          await active.stop();
        } else if (this.activeUsers.has(auth.userId)) {
          fail('A lecture is already recording for this account.');
          return;
        }
        if (!process.env.GEMINI_API_KEY) {
          fail('Set GEMINI_API_KEY on the backend to enable transcription.');
          return;
        }
        userId = auth.userId;
        this.activeUsers.add(userId);
        this.activeSessions.set(userId, {
          lectureId: () => id,
          stop: stopForShutdown,
        });
        clearTimeout(authDeadline);
        expiry = setTimeout(
          () => fail('Recording session expired. Sign in and resume.'),
          Math.min(auth.expiresAt.getTime() - Date.now(), 2 * 60 * 60 * 1000),
        );
        if ('lectureId' in input && input.lectureId !== undefined) {
          if (typeof input.lectureId !== 'string')
            throw new Error('Invalid lecture ID.');
          const lecture = await this.db.lecture.findFirst({
            where: { id: input.lectureId, userId, endedAt: null },
          });
          if (!lecture) {
            fail('This lecture cannot be resumed.');
            return;
          }
          id = lecture.id;
          transcript = transcriptionOnly ? '' : lecture.transcript;
          baseDuration = transcriptionOnly ? 0 : lecture.durationMs;
        } else {
          if (!('courseId' in input) || typeof input.courseId !== 'string') {
            fail('Choose a course before recording.');
            return;
          }
          const course = await this.db.course.findFirst({
            where: { id: input.courseId, userId },
            select: { id: true },
          });
          if (!course) {
            fail('Choose one of your courses before recording.');
            return;
          }
          const lecture = await this.db.lecture.create({
            data: { userId, courseId: course.id },
          });
          id = lecture.id;
        }
        if (ending) return;
        if (!transcriptionOnly) {
          lease = new Date(Date.now() + 120000);
          const acquired = await this.db.lecture.updateMany({
            where: {
              id,
              OR: [{ streamLease: null }, { streamLease: { lt: new Date() } }],
            },
            data: { streamLease: lease },
          });
          if (!acquired.count) {
            lease = undefined;
            fail('This lecture is still finishing. Try Resume shortly.');
            return;
          }
          const lecture = await this.db.lecture.findUniqueOrThrow({
            where: { id },
          });
          send({
            type: 'session',
            lectureId: id,
            courseId: lecture.courseId,
            transcript,
            durationMs: baseDuration,
            notes: lecture.notes,
            equations: lecture.equations,
          });
        }
        await connect();
        if (ending) return;
        ready = true;
        startedAt = lastAudioAt = Date.now();
        heartbeat = setInterval(() => {
          if (Date.now() - lastAudioAt > 20000) {
            fail('No microphone audio received. Recording has paused.');
            return;
          }
          void persist().catch(() =>
            fail('Could not save the lecture. Recording has paused.'),
          );
          send({ type: 'heartbeat', durationMs: durationMs() });
        }, 5000);
        flush = setInterval(() => {
          void processNotes();
        }, 15000);
        rollover = setInterval(
          () => {
            void rotate();
          },
          9 * 60 * 1000,
        );
        send({ type: 'ready' });
      } catch (error) {
        this.logger.warn('Lecture stream initialization failed.');
        fail(
          error instanceof HttpException
            ? error.message
            : 'Could not start transcription. Check your connection and try again.',
        );
      }
    };

    client.on('message', (raw, binary) => {
      if (ending) return;
      if (!initializing) {
        initializing = true;
        if (binary) {
          fail('Authenticate before streaming audio.');
          return;
        }
        void start(raw);
        return;
      }
      if (binary) {
        if (!ready) {
          fail('Transcription is not ready for audio.');
          return;
        }
        const data = bytes(raw);
        if (
          data.length % 2 ||
          !data.length ||
          receivedBytes + data.length >
            (Date.now() - startedAt) * sampleBytesPerMs + 64000
        ) {
          fail('Invalid audio stream.');
          return;
        }
        receivedBytes += data.length;
        lastAudioAt = Date.now();
        try {
          if (rotating) {
            queuedBytes += data.length;
            if (queuedBytes > 640000) {
              fail(
                'Transcription is taking too long to reconnect. Recording has paused.',
              );
              return;
            }
            queued.push(data);
          } else {
            sendAudio(data);
            let squareSum = 0;
            for (let offset = 0; offset < data.length; offset += 2)
              squareSum += data.readInt16LE(offset) ** 2;
            const quiet = Math.sqrt(squareSum / (data.length / 2)) < 160;
            silenceMs = quiet ? silenceMs + data.length / sampleBytesPerMs : 0;
            // The clock schedules processing, never a cut through a spoken word.
            if (silenceMs >= 400 && Date.now() - lastFlushAt >= 15000) {
              upstream?.sendRealtimeInput({ audioStreamEnd: true });
              lastFlushAt = Date.now();
            }
          }
        } catch {
          fail('Could not stream microphone audio. Recording has paused.');
        }
      } else {
        try {
          const input: unknown = JSON.parse(bytes(raw).toString());
          if (
            !input ||
            typeof input !== 'object' ||
            !('type' in input) ||
            (input.type !== 'pause' && input.type !== 'stop')
          )
            throw new Error('Invalid control message.');
          if (!ready) {
            fail('Wait for transcription to connect.');
            return;
          }
          void finish(input.type);
        } catch {
          fail('Invalid recording command.');
        }
      }
    });
    client.on('error', () => fail('Recording connection failed.'));
    client.on('close', () => {
      void finish('pause');
    });
  }
}
