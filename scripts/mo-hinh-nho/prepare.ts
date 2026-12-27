/** npm run model:prepare. Lập chỉ mục câu mẫu bằng mô hình đã huấn luyện trong model-e5/. Không dùng câu thử hay lịch sử thật. */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bank, fingerprint } from "@/lib/chatbot/brain/semantic/bank";
import { encoder, folder, width } from "@/lib/chatbot/brain/semantic/encoder";

const rows = bank(), encode = await encoder(), vectors = new Float32Array(rows.length * width);
const seen = new Map<string, number>();
for (const [i, { text }] of rows.entries()) {
  const at = seen.get(text);
  vectors.set(at === undefined ? await encode(text) : vectors.subarray(at, at + width), i * width);
  seen.set(text, i * width);
}
await writeFile(join(folder, "examples.bin"), Buffer.concat([Buffer.from(fingerprint(rows)), Buffer.from(vectors.buffer)]));
console.log("E5:", rows.length, "câu mẫu");
