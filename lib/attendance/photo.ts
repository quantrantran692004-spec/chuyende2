import sharp from "sharp";
import { createHash } from "node:crypto";

export function photoDigest(photo:string) {
  return createHash("sha256").update(photo).digest("hex");
}

// Chỉ lưu bản JPEG giải mã lại, không giữ siêu dữ liệu hoặc ảnh gốc.
export async function normalizePortrait(photo:string) {
  try {
    const image = sharp(Buffer.from(photo.split(",")[1],"base64"),{limitInputPixels:640*640,failOn:"error"});
    const {format,width,height} = await image.metadata();
    if (format !== "jpeg" || width < 160 || height < 160) return null;
    const stats = await image.stats();
    if (stats.channels.every(c => c.stdev < 5) || stats.channels.every(c => c.mean < 18)) return null;
    const jpeg = await image.resize(280,280,{fit:"cover"}).jpeg({quality:80}).toBuffer();
    return "data:image/jpeg;base64," + jpeg.toString("base64");
  } catch { return null; }
}
