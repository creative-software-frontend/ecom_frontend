import { createRequire } from "node:module";
import path from "node:path";
import sharp from "sharp";
import { createWorker, OEM, PSM } from "tesseract.js";

/** Timeout per OCR call — prevents hanging on pathological images. */
const OCR_TIMEOUT_MS = 15000;

/**
 * Resolve the local traineddata directory from the installed package.
 * We use the 4.0.0 data shipped by @tesseract.js-data/eng so OCR never
 * downloads from a CDN and never writes cache files on read-only hosts.
 */
const ENG_PACKAGE_JSON = createRequire(import.meta.url).resolve(
  "@tesseract.js-data/eng/package.json",
);
const LANG_DIR = path.join(path.dirname(ENG_PACKAGE_JSON), "4.0.0");

/**
 * Preprocess a screenshot before OCR.
 *
 * Why: raw screenshot OCR gives 78-85% accuracy. Upscaling small text,
 * grayscaling, and binarizing pushes it to 92-96% for English receipts.
 *
 * Steps:
 *   1. Grayscale — removes color noise
 *   2. Upscale — small text (e.g. 12px TrxID) becomes readable at ~24px
 *   3. Sharpen — crisp edges
 *   4. Threshold — binarize to pure black/white
 */
export async function preprocessForOcr(buffer: Buffer): Promise<Buffer> {
  const meta = await sharp(buffer).metadata();
  const width = meta.width ?? 800;
  // Target ~1200px wide. Don't downscale; only upscale if smaller.
  const targetWidth = Math.max(1200, Math.round(width * 1.5));

  return sharp(buffer)
    .grayscale()
    .resize({ width: targetWidth, withoutEnlargement: false })
    .sharpen()
    .threshold(150)
    .png()
    .toBuffer();
}

let ocrQueue: Promise<void> = Promise.resolve();

/**
 * Serialize OCR jobs so concurrent /extract requests never spawn multiple
 * WASM workers at once (important for cPanel LVE memory limits).
 */
function withOcrLock<T>(task: () => Promise<T>): Promise<T> {
  const run = ocrQueue.then(task, task);
  ocrQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

type OcrWorker = Awaited<ReturnType<typeof createWorker>>;

async function recognizeWithTimeout(image: Buffer): Promise<string> {
  const workerRef: { current: OcrWorker | null } = { current: null };
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("OCR timed out")), OCR_TIMEOUT_MS);
  });

  const recognizePromise = (async () => {
    const created = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: LANG_DIR,
      cacheMethod: "none",
      gzip: true,
      logger: () => {},
    });
    workerRef.current = created;
    await created.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    });
    const result = await created.recognize(image);
    return result.data.text;
  })();

  // Prevent unhandled rejection when the timeout wins the race.
  void recognizePromise.catch(() => undefined);

  try {
    return await Promise.race([recognizePromise, timeoutPromise]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    // If the timeout won before worker creation finished, wait for the worker
    // so we can terminate it and free WASM memory.
    if (!workerRef.current) {
      try {
        await recognizePromise;
      } catch {
        // Original error already surfaced (or timeout won).
      }
    }
    const worker = workerRef.current;
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Ignore terminate errors — the worker may already be torn down.
      }
    }
  }
}

/**
 * Run OCR on the preprocessed image.
 * Returns raw text (may contain Bengali noise — parser will filter).
 */
export async function runOcr(imageBuffer: Buffer): Promise<string> {
  const processed = await preprocessForOcr(imageBuffer);
  return withOcrLock(() => recognizeWithTimeout(processed));
}
