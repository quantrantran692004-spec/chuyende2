/** npm run model:prepare. Không dùng câu thử hay lịch sử thật để lập chỉ mục. */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, basename } from "node:path";
import { onnx } from "onnx-proto";
import { Tokenizer } from "@huggingface/tokenizers";
import { bank, fingerprint } from "@/lib/chatbot/brain/semantic/bank";
import { encoder, folder, width } from "@/lib/chatbot/brain/semantic/encoder";

const source = "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/";
async function asset(file: string, checksum: string) {
  const path = join(".e5", basename(file));
  let data = await readFile(path).catch(() => null);
  if (!data) {
    const response = await fetch(source + file, { signal: AbortSignal.timeout(180_000) });
    if (!response.ok) throw Error(file + ": " + response.status);
    data = Buffer.from(await response.arrayBuffer());
  }
  if (createHash("sha256").update(data).digest("hex") !== checksum) throw Error("Sai SHA-256 của " + file);
  await writeFile(path, data);
  return data;
}

const rows = bank();
async function compact() {
  await mkdir(".e5", { recursive: true });
  await mkdir(folder, { recursive: true });
  const config = await asset("tokenizer_config.json", "a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b");
  const tokenizer = JSON.parse((await asset("tokenizer.json", "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39")).toString());
  const model = onnx.ModelProto.decode(await asset("onnx/model_quantized.onnx", "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193"));
  const weights = model.graph!.initializer!.find(t => t.name === "embeddings.word_embeddings.weight_quantized")!;
  if (Number(weights.dims![1]) !== width) throw Error("Sai bảng từ E5");
  // Giữ nguyên cách tách câu mẫu, các ký tự đơn, âm tiết tiếng Việt và các đoạn ngắn không dấu.
  const original = new Tokenizer(tokenizer, JSON.parse(config.toString()));
  const keep = new Set<number>(tokenizer.added_tokens.map(t => t.id));
  for (const row of rows) for (const id of original.encode("query: " + row.text).ids) keep.add(id);
  const ids: number[] = [];
  tokenizer.model.vocab = tokenizer.model.vocab.filter(([word], id) => {
    if (!keep.has(id) && !(word.length <= 3 && /^[▁!-~]+$/.test(word)) &&
        !(/^[▁a-zA-ZÀ-ÿĂăĐđĨĩŨũƠơƯưẠ-ỹ]+$/.test(word) && /[À-ÿĂăĐđĨĩŨũƠơƯưẠ-ỹ]/.test(word))) return false;
    ids.push(id);
    return true;
  });
  for (const token of tokenizer.added_tokens) token.id = ids.indexOf(token.id);
  const reduced = Buffer.alloc(ids.length * width);
  ids.forEach((id, i) => reduced.set(weights.rawData!.subarray(id * width, (id + 1) * width), i * width));
  weights.rawData = reduced;
  weights.dims![0] = ids.length;
  await writeFile(join(folder, "model.onnx"), onnx.ModelProto.encode(model).finish());
  await writeFile(join(folder, "tokenizer.json"), JSON.stringify(tokenizer));
  await writeFile(join(folder, "tokenizer_config.json"), config);
  console.log("E5:", ids.length, "token");
}

async function prepare() {
  await compact();
  const encode = await encoder(), vectors = new Float32Array(rows.length * width);
  const seen = new Map<string, number>();
  for (const [i, { text }] of rows.entries()) {
    const at = seen.get(text);
    vectors.set(at === undefined ? await encode(text) : vectors.subarray(at, at + width), i * width);
    seen.set(text, i * width);
  }
  await writeFile(join(folder, "examples.bin"), Buffer.concat([Buffer.from(fingerprint(rows)), Buffer.from(vectors.buffer)]));
  console.log("E5:", rows.length, "câu mẫu");
}

await prepare();
