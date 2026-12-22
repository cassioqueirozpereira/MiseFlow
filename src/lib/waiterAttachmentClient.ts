export type SupportedAttachmentMime =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp';

const MAX_PDF_BYTES = 3_600_000;
const MAX_RAW_IMAGE_BYTES = 15_000_000;
const MAX_IMAGE_DIMENSION = 1800;

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler o arquivo selecionado.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao ler o arquivo selecionado.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível processar a imagem selecionada.'));
    img.src = src;
  });
}

/**
 * Prepara um PDF ou imagem para upload seguro, comprimindo imagens automaticamente
 * no navegador para manter boa leitura de documentos fotografados com carregamento rápido.
 */
export async function prepareAttachmentForUpload(file: File): Promise<{
  fileName: string;
  mimeType: SupportedAttachmentMime;
  contentBase64: string;
}> {
  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');

  if (isPdf) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error('O PDF excede o limite de 3,5 MB por anexo.');
    }
    const dataUrl = await readBlobAsDataUrl(file);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
      throw new Error('Formato de PDF inválido.');
    }
    return {
      fileName: file.name,
      mimeType: 'application/pdf',
      contentBase64: dataUrl.slice(commaIdx + 1),
    };
  }

  const isImage =
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    /\.(jpe?g|png|webp)$/i.test(lowerName);

  if (!isImage) {
    throw new Error('Formato não suportado. Envie apenas PDF ou imagens (JPEG, PNG, WebP).');
  }

  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('A imagem selecionada é muito grande (máximo 15 MB antes da compressão).');
  }

  const rawDataUrl = await readBlobAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width || 1, img.height || 1));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a processamento de imagem.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.8);
  const commaIdx = compressedDataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Falha ao comprimir a imagem.');
  }

  const normalizedName = lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')
    ? file.name
    : `${file.name.replace(/\.[^.]+$/, '')}.jpg`;

  return {
    fileName: normalizedName,
    mimeType: 'image/jpeg',
    contentBase64: compressedDataUrl.slice(commaIdx + 1),
  };
}

/**
 * Emite um alerta sonoro duplo via Web Audio API (desbloqueado após clique do usuário).
 */
export function playChecklistUrgentBeep(audioCtx: AudioContext | null): boolean {
  if (!audioCtx) return false;
  try {
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const now = audioCtx.currentTime;
    const tones = [880, 1046.5, 880];
    tones.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.13);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.14);
    });
    return true;
  } catch {
    return false;
  }
}
