const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 96 * 1024;
const AVATAR_SIZE = 256;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];
const QUALITIES = [0.85, 0.7, 0.55, 0.4];

function decodedSize(dataUrl: string): number {
  const b64 = dataUrl.split(",")[1] ?? "";
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片解析失败，请更换图片"));
    img.src = url;
  });
}

/** 浏览器端：把用户选择的图片居中裁剪并压缩为 256×256 的 JPEG data URL（≤96KB） */
export async function compressAvatarFile(file: File): Promise<string> {
  if (!ALLOWED.includes(file.type)) throw new Error("仅支持 JPG / PNG / WebP 图片");
  if (file.size > MAX_INPUT_BYTES) throw new Error("图片过大（原图请控制在 8MB 以内）");
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) throw new Error("图片解析失败，请更换图片");
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("当前浏览器不支持图片处理");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    const side = Math.min(w, h);
    ctx.drawImage(
      img,
      (w - side) / 2,
      (h - side) / 2,
      side,
      side,
      0,
      0,
      AVATAR_SIZE,
      AVATAR_SIZE
    );
    for (const q of QUALITIES) {
      const dataUrl = canvas.toDataURL("image/jpeg", q);
      if (decodedSize(dataUrl) <= MAX_OUTPUT_BYTES) return dataUrl;
    }
    throw new Error("图片压缩后仍然过大，请更换图片");
  } finally {
    URL.revokeObjectURL(url);
  }
}
