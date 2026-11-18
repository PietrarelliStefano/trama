/**
 * Video export (§8): WebCodecs `VideoEncoder` + mp4-muxer (H.264), WebM VP9 when H.264 is not
 * available, otherwise a clear Italian error. Every frame carries its exact timestamp
 * (`frame × 1/fps`), never the wall clock; the export can be aborted and never leaves half a file.
 */
import { sceneAt, totalDuration, type BoardDoc } from "@mind/board-core";
import { ArrayBufferTarget as Mp4Target, Muxer as Mp4Muxer } from "mp4-muxer";
import { ArrayBufferTarget as WebmTarget, Muxer as WebmMuxer } from "webm-muxer";
import { drawFrame, layoutFor, type FrameOptions } from "./frame";
import { it } from "./it";
import { frameSize, type Aspect, type Resolution } from "./layout";

export interface VideoPlan {
  fps: number;
  /** Number of frames: the last one shows the end of the board. */
  frames: number;
  /** Seconds of board time shown by frame `i`. */
  timeOf: (i: number) => number;
  /** Microsecond timestamp of frame `i` (`i × 1/fps`). */
  timestampOf: (i: number) => number;
  /** Microseconds each frame lasts. */
  frameDuration: number;
  /** Length of the video in seconds (`frames / fps`): the board's length within one frame. */
  duration: number;
}

/** Frames of a board at `fps`: board length + at most one frame (criterion 5, ±1 frame). */
export function videoPlan(doc: Pick<BoardDoc, "phases">, fps = 30): VideoPlan {
  const total = totalDuration(doc);
  const frames = Math.floor(total * fps + 1e-9) + 1;
  return {
    fps,
    frames,
    timeOf: (i) => Math.min(i / fps, total),
    timestampOf: (i) => Math.round((i * 1_000_000) / fps),
    frameDuration: Math.round(1_000_000 / fps),
    duration: frames / fps,
  };
}

export class ExportUnsupportedError extends Error {
  readonly code = "EXPORT_UNSUPPORTED";
  constructor(message: string) {
    super(message);
    this.name = "ExportUnsupportedError";
  }
}

export type VideoCodec = "avc" | "vp9";

export interface VideoChoice {
  codec: VideoCodec;
  config: VideoEncoderConfig;
  mimeType: string;
  extension: "mp4" | "webm";
}

/** Bitrate for a frame size at 30 fps: about 0.15 bits per pixel. */
const bitrateFor = (width: number, height: number, fps: number) => Math.round(width * height * fps * 0.15);

/**
 * Picks H.264 (MP4) if the browser can encode it at this size, else VP9 (WebM).
 * Throws `ExportUnsupportedError` when neither works.
 */
export async function chooseCodec(
  width: number,
  height: number,
  fps: number,
  prefer: VideoCodec = "avc",
): Promise<VideoChoice> {
  const Encoder = (globalThis as { VideoEncoder?: typeof VideoEncoder }).VideoEncoder;
  if (!Encoder) throw new ExportUnsupportedError(it.errors.noWebCodecs);
  const base = { width, height, framerate: fps, bitrate: bitrateFor(width, height, fps) };
  const options: VideoChoice[] = [
    // H.264 High, level 5.1: enough for 1080p60 and 4K30.
    {
      codec: "avc",
      config: { ...base, codec: "avc1.640033", avc: { format: "avc" } },
      mimeType: "video/mp4",
      extension: "mp4",
    },
    { codec: "vp9", config: { ...base, codec: "vp09.00.41.08" }, mimeType: "video/webm", extension: "webm" },
  ];
  if (prefer === "vp9") options.reverse();
  for (const choice of options) {
    try {
      const support = await Encoder.isConfigSupported(choice.config);
      if (support.supported) return choice;
    } catch {
      // An unknown codec string throws in some browsers: try the next one.
    }
  }
  throw new ExportUnsupportedError(it.errors.noCodec);
}

export interface VideoExportOptions extends FrameOptions {
  aspect?: Aspect;
  resolution?: Resolution;
  fps?: number;
  /** Prefer a codec (tests); the other one is still the fallback. */
  prefer?: VideoCodec;
  signal?: AbortSignal;
  /** 0–1, called after each frame. */
  onProgress?: (done: number) => void;
}

export interface VideoExport {
  blob: Blob;
  mimeType: string;
  extension: "mp4" | "webm";
  codec: VideoCodec;
  width: number;
  height: number;
  frames: number;
  duration: number;
}

function abortError(): DOMException {
  return new DOMException(it.errors.aborted, "AbortError");
}

/** Waits until the encoder's queue is short, so memory stays bounded. */
async function backpressure(encoder: VideoEncoder): Promise<void> {
  while (encoder.encodeQueueSize > 6) {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      encoder.addEventListener("dequeue", done, { once: true });
      setTimeout(done, 20);
    });
  }
}

/** Waits for the suite's fonts before the first frame (§12), when the page has any. */
async function fontsReady(): Promise<void> {
  const fonts = (globalThis as { document?: { fonts?: { ready: Promise<unknown> } } }).document?.fonts;
  if (fonts) await fonts.ready;
}

/** Renders and encodes the whole board. Browser only (WebCodecs + OffscreenCanvas). */
export async function exportVideo(doc: BoardDoc, options: VideoExportOptions = {}): Promise<VideoExport> {
  const aspect = options.aspect ?? doc.settings.aspect;
  const fps = options.fps ?? 30;
  const { width, height } = frameSize(aspect, options.resolution ?? 1080);
  const choice = await chooseCodec(width, height, fps, options.prefer);
  if (typeof OffscreenCanvas === "undefined") throw new ExportUnsupportedError(it.errors.noCanvas);
  if (options.signal?.aborted) throw abortError();
  await fontsReady();

  const plan = videoPlan(doc, fps);
  const layout = layoutFor(doc, width, height, options);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { alpha: false })!;

  const mp4 = choice.codec === "avc";
  const target = mp4 ? new Mp4Target() : new WebmTarget();
  const muxer = mp4
    ? new Mp4Muxer({
        target: target as Mp4Target,
        video: { codec: "avc", width, height, frameRate: fps },
        fastStart: "in-memory",
        firstTimestampBehavior: "offset",
      })
    : new WebmMuxer({
        target: target as WebmTarget,
        video: { codec: "V_VP9", width, height, frameRate: fps },
        firstTimestampBehavior: "offset",
      });

  let failure: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) =>
      (muxer as { addVideoChunk(c: EncodedVideoChunk, m?: EncodedVideoChunkMetadata): void }).addVideoChunk(
        chunk,
        meta,
      ),
    error: (e) => {
      failure = new Error(it.errors.encoder(e.message));
    },
  });
  encoder.configure(choice.config);

  try {
    for (let i = 0; i < plan.frames; i++) {
      if (options.signal?.aborted) throw abortError();
      if (failure) throw failure;
      drawFrame(ctx, doc, sceneAt(doc, plan.timeOf(i)), layout, options);
      const frame = new VideoFrame(canvas, { timestamp: plan.timestampOf(i), duration: plan.frameDuration });
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      options.onProgress?.((i + 1) / plan.frames);
      await backpressure(encoder);
    }
    await encoder.flush();
    if (failure) throw failure;
    muxer.finalize();
  } catch (e) {
    if (encoder.state !== "closed") encoder.close();
    throw e;
  }
  if (encoder.state !== "closed") encoder.close();

  const blob = new Blob([target.buffer!], { type: choice.mimeType });
  return {
    blob,
    mimeType: choice.mimeType,
    extension: choice.extension,
    codec: choice.codec,
    width,
    height,
    frames: plan.frames,
    duration: plan.duration,
  };
}
