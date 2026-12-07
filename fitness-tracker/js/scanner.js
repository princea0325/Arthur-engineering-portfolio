// scanner.js — camera barcode scanning + nutrition label OCR.
//
// NOTE: browsers only allow camera access on secure pages: https://… or http://localhost.

const ZXING_URL = 'https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/+esm';
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

/**
 * Start scanning barcodes from the camera into <video>.
 * Calls onCode(code) once a barcode is read. Returns a function that stops the camera.
 */
export async function startBarcodeScan(videoEl, onCode) {
  // Option A: built-in detector (Chrome on Android, some desktops).
  if ('BarcodeDetector' in window) {
    const supported = await window.BarcodeDetector.getSupportedFormats?.().catch(() => []) || [];
    if (BARCODE_FORMATS.some(f => supported.includes(f))) {
      const detector = new window.BarcodeDetector({ formats: BARCODE_FORMATS.filter(f => supported.includes(f)) });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      videoEl.srcObject = stream;
      await videoEl.play();
      let running = true;
      const stop = () => { running = false; stream.getTracks().forEach(t => t.stop()); videoEl.srcObject = null; };
      const loop = async () => {
        if (!running) return;
        try {
          const codes = await detector.detect(videoEl);
          if (codes.length) { stop(); onCode(codes[0].rawValue); return; }
        } catch { /* frame not ready yet */ }
        setTimeout(loop, 200);
      };
      loop();
      return stop;
    }
  }

  // Option B: ZXing library (iPhone Safari and everything else).
  const { BrowserMultiFormatReader } = await import(ZXING_URL);
  const reader = new BrowserMultiFormatReader();
  let done = false;
  const controls = await reader.decodeFromConstraints(
    { video: { facingMode: 'environment' } }, videoEl,
    (result, _err, ctrl) => {
      if (result && !done) { done = true; ctrl.stop(); onCode(result.getText()); }
    }
  );
  return () => controls.stop();
}

// Load a classic <script> once (Tesseract ships that way).
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Could not load OCR library — are you online?'));
    document.head.appendChild(s);
  });
}

// Shrink huge phone photos and boost contrast: OCR reads crisp black-on-white best.
async function prepareImage(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const gray = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    const v = Math.max(0, Math.min(255, (gray - 128) * 1.6 + 128)); // contrast boost
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

/** Read the text on a nutrition label photo. onProgress(0..1) for a progress bar. */
export async function ocrLabel(file, onProgress = () => {}) {
  await loadScript(TESSERACT_URL);
  const canvas = await prepareImage(file);
  const { data } = await window.Tesseract.recognize(canvas, 'eng', {
    logger: m => { if (m.status === 'recognizing text') onProgress(m.progress); },
  });
  return data.text;
}
