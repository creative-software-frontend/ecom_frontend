import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { runOcr } from "../src/lib/ocr.js";
import { parseOcrText } from "../src/lib/ocrParser.js";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function makeReceiptPng(lines: string[]): Promise<Buffer> {
  const lineHeight = 56;
  const top = 70;
  const height = top + lines.length * lineHeight + 60;
  const width = 900;
  const text = lines
    .map((line, index) => {
      const y = top + index * lineHeight;
      return `<text x="60" y="${y}" font-size="40" font-family="DejaVu Sans, Arial, sans-serif" fill="#111111">${escapeXml(line)}</text>`;
    })
    .join("\n");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  ${text}
</svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}

describe("offline OCR pipeline (tesseract.js + @tesseract.js-data/eng)", () => {
  it("extracts trx id, amount, and account from a synthetic receipt without system tesseract", async () => {
    const image = await makeReceiptPng([
      "bKash Payment Successful",
      "TrxID: 9J4K8LMNPQ",
      "Amount: BDT 1500",
      "From: 01712345678",
    ]);

    const rawText = await runOcr(image);
    const parsed = parseOcrText(rawText);

    expect(rawText.toUpperCase()).toContain("9J4K8LMNPQ");
    expect(parsed.trxId).toBe("9J4K8LMNPQ");
    expect(parsed.amount).toBe(1500);
    expect(parsed.account).toBe("01712345678");
    expect(parsed.confidence).toBe(100);
  }, 60000);
});
