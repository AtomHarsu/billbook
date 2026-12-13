/**
 * Reads the text off a photo of a bill, entirely inside the person's browser,
 * with PaddleOCR (open source, via ppu-paddle-ocr). Nothing is uploaded and no
 * API key is needed.
 *
 * The first read downloads the small recognition model (about 6 MB) and the
 * WebAssembly runtime; the browser keeps them for later reads. Browser-only:
 * the library is imported lazily so pages that never scan do not load it.
 */

export type OcrStage = "loading" | "reading";

interface OcrService {
  recognize(image: unknown): Promise<{ text: string; confidence: number }>;
}

let servicePromise: Promise<OcrService> | null = null;

function loadService(): Promise<OcrService> {
  if (!servicePromise) {
    servicePromise = (async () => {
      const { PaddleOcrService } = await import("ppu-paddle-ocr/web");
      const service = new PaddleOcrService();
      await service.initialize();
      return service as unknown as OcrService;
    })().catch((e) => {
      servicePromise = null; // let the next try start clean
      throw e;
    });
  }
  return servicePromise;
}

/** Draws the photo upright and at a sensible size: phone photos are huge, and OCR gains nothing past ~2000px. */
async function toCanvas(file: File, maxSide = 2000): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bitmap = await createImageBitmap(file);
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't process images.");
  ctx.fillStyle = "#fff"; // transparent PNGs would otherwise read as black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas;
}

export async function readBillImage(file: File, onStage?: (stage: OcrStage) => void): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose a photo or screenshot of the bill. For a PDF, take a screenshot of it.");
  }
  onStage?.("loading");
  const [service, canvas] = await Promise.all([loadService(), toCanvas(file)]);
  onStage?.("reading");
  const result = await service.recognize(canvas);
  return result.text ?? "";
}
