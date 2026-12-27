/** Chỉ chạy ở máy chủ. Toàn bộ tệp đã chuẩn bị trước, khi hỏi không tải gì từ mạng. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Tokenizer } from "@huggingface/tokenizers";
import { env, InferenceSession, Tensor } from "onnxruntime-web";

export const folder = join(process.cwd(), "model-e5");
export const width = 384;
const json = async (name: string) => JSON.parse(await readFile(join(folder, name), "utf8"));

export async function encoder() {
  const tokenizer = new Tokenizer(await json("tokenizer.json"), await json("tokenizer_config.json"));
  env.wasm.numThreads = 1;
  const session = await InferenceSession.create(await readFile(join(folder, "model.onnx")), { executionProviders: ["wasm"] });
  return async (text: string) => {
    const { ids } = tokenizer.encode("query: " + text.normalize("NFC").trim());
    if (ids.length > 64) ids.splice(63, ids.length - 64); // Giữ ký hiệu kết câu.
    const n = ids.length;
    const tensor = (data: BigInt64Array) => new Tensor("int64", data, [1, n]);
    const out = await session.run({
      input_ids: tensor(BigInt64Array.from(ids, BigInt)),
      attention_mask: tensor(new BigInt64Array(n).fill(1n)),
      token_type_ids: tensor(new BigInt64Array(n)),
    });
    const hidden = out.last_hidden_state.data;
    if (!(hidden instanceof Float32Array) || hidden.length !== n * width) throw Error("Sai kích thước E5");
    // Không đệm, lấy trung bình các token rồi chuẩn hóa L2.
    const vector = new Float32Array(width);
    for (let i = 0; i < hidden.length; i++) vector[i % width] += hidden[i];
    const norm = Math.hypot(...vector);
    if (!norm || !Number.isFinite(norm)) throw Error("Vector E5 không hợp lệ");
    return vector.map(x => x / norm);
  };
}
