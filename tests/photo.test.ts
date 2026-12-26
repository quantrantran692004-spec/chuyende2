import { expect, it } from "vitest";
import sharp from "sharp";
import { normalizePortrait, photoDigest } from "@/lib/attendance/photo";
import { captureSchema, scanRequestSchema } from "@/lib/common/validation-schemas";

const fingerprint = "a".repeat(64);
const jpeg = async (size: number, solid = false) => {
  const pixels = Buffer.alloc(size * size * 3, 160);
  if (!solid) pixels.fill(20,0,Math.floor(pixels.length / 2));
  return "data:image/jpeg;base64," + (await sharp(pixels,{raw:{width:size,height:size,channels:3}}).jpeg().toBuffer()).toString("base64");
};

it("bắt buộc có ảnh khi gửi điểm danh", async () => {
  const scan = {s:"11111111-1111-4111-8111-111111111111",n:1,sig:"a".repeat(16),deviceFingerprint:fingerprint};
  expect(scanRequestSchema.safeParse(scan).success).toBe(false);
  expect(scanRequestSchema.safeParse({...scan,photo:await jpeg(320)}).success).toBe(true);
  expect(captureSchema.safeParse({deviceFingerprint:fingerprint,photo:"https://example.org/anh.jpg"}).success).toBe(false);
});
it("từ chối tệp hỏng, ảnh trống, ảnh quá nhỏ hoặc quá lớn", async () => {
  for (const photo of ["data:image/jpeg;base64,/9j/QQ==", await jpeg(320,true), await jpeg(80), await jpeg(641)]) {
    expect(await normalizePortrait(photo)).toBeNull();
  }
});
it("chuẩn hóa JPEG trước khi liên kết với lượt quét", async () => {
  const raw = await jpeg(320);
  const photo = await normalizePortrait(raw);
  expect(photo).toBeTruthy();
  expect(captureSchema.safeParse({deviceFingerprint:fingerprint,photo}).success).toBe(true);
  expect(photoDigest(photo!)).not.toBe(photoDigest(raw));
  const info = await sharp(Buffer.from(photo!.split(",")[1],"base64")).metadata();
  expect(info).toMatchObject({width:280,height:280,format:"jpeg"});
  expect(info.exif).toBeUndefined();
});
