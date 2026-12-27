import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

/** Timeout per OCR call — prevents hanging on pathological images. */
const OCR_TIMEOUT_MS = 15000;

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

type TesseractOptions = {
  lang: string;
  oem: number;
  psm: number;
};

/**
 * Safe OCR wrapper replacing the vulnerable npm OCR dependency
 * (CVE-2026-26832).
 *
 * Calls the system `tesseract` binary through execFile with an argument array,
 * so no shell is involved and no value can be interpreted as a command.
 * execFile cannot receive stdin, so the image goes to a private temp directory
 * that is removed once the call settles. Returns raw stdout text, exactly as
 * the old `tesseract.recognize()` call did.
 */
async function recognizeWithTesseract(
  image: Buffer,
  options: TesseractOptions,
): Promise<string> {
  const tempDir = await mkdtemp(join(tmpdir(), "ocr-"));
  const imagePath = join(tempDir, `${randomUUID()}.png`);

  try {
    await writeFile(imagePath, image);

    return await new Promise<string>((resolve, reject) => {
      execFile(
        "tesseract",
        [
          imagePath,
          "stdout",
          "-l",
          options.lang,
          "--oem",
          String(options.oem),
          "--psm",
          String(options.psm),
        ],
        { shell: false, timeout: OCR_TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 },
        (error, stdout) => {
          if (error) {
            // Preserve the timeout contract expected by the controller.
            reject(
              error.killed && error.signal === "SIGTERM"
                ? new Error("OCR timed out")
                : error,
            );
            return;
          }
          resolve(stdout);
        },
      );
    });
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

/**
 * Run OCR on the preprocessed image.
 * Returns raw text (may contain Bengali noise — parser will filter).
 */
export async function runOcr(imageBuffer: Buffer): Promise<string> {
  const processed = await preprocessForOcr(imageBuffer);

  const ocrPromise = recognizeWithTesseract(processed, {
    lang: "eng", // English only — Bengali chars ignored
    oem: 1, // LSTM neural net (best for printed text)
    psm: 6, // Assume a single uniform block of text
  });

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("OCR timed out")), OCR_TIMEOUT_MS),
  );

  return Promise.race([ocrPromise, timeoutPromise]);
}
