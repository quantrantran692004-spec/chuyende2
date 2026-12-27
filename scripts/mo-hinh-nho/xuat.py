"""Rút gọn bảng từ, đổi mô hình vừa huấn luyện sang ONNX 8 bit. python xuat.py <data.json> <thư mục mô hình> <thư mục model-e5>"""
import json, re, sys, tempfile, unicodedata
from pathlib import Path
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from tokenizers import Tokenizer
from transformers import AutoModel

data, source, target = json.loads(Path(sys.argv[1]).read_text()), Path(sys.argv[2]), Path(sys.argv[3])
strip = lambda t: unicodedata.normalize("NFD", t.replace("đ", "d").replace("Đ", "D")).encode("ascii", "ignore").decode()
config = json.loads((source / "tokenizer.json").read_text())
original = Tokenizer.from_file(str(source / "tokenizer.json")); original.no_truncation(); original.no_padding()

# Giữ token của mọi câu dạy (có dấu và không dấu), các đoạn ngắn và âm tiết tiếng Việt. Câu của bộ đo "nine", "others" không được góp vào.
texts = [r["text"] for name, rows in data.items() if name not in ("nine", "others") for r in rows]
keep = {t["id"] for t in config["added_tokens"]}
for text in texts:
    for t in (text, text.lower(), strip(text), strip(text.lower())): keep.update(original.encode("query: " + t).ids)
short, letters, marked = re.compile(r"^[▁!-~]+$"), re.compile(r"^[▁a-zA-ZÀ-ÿĂăĐđĨĩŨũƠơƯưẠ-ỹ]+$"), re.compile(r"[À-ÿĂăĐđĨĩŨũƠơƯưẠ-ỹ]")
ids = [i for i, (word, _) in enumerate(config["model"]["vocab"]) if i in keep or (len(word) <= 3 and short.match(word)) or (letters.match(word) and marked.search(word))]
at = {old: new for new, old in enumerate(ids)}
config["model"]["vocab"] = [config["model"]["vocab"][i] for i in ids]
config["model"]["unk_id"] = at[config["model"]["unk_id"]]
config["added_tokens"] = [{**t, "id": at[t["id"]]} for t in config["added_tokens"] if t["id"] in at]
for special in (config.get("post_processor") or {}).get("special_tokens", {}).values(): special["ids"] = [at[i] for i in special["ids"]]
config["truncation"] = config["padding"] = None
target.mkdir(parents=True, exist_ok=True)
(target / "tokenizer.json").write_text(json.dumps(config, ensure_ascii=False, separators=(",", ":")))
(target / "tokenizer_config.json").write_text((source / "tokenizer_config.json").read_text())

model = AutoModel.from_pretrained(source, attn_implementation="eager").eval()
model.embeddings.word_embeddings = torch.nn.Embedding.from_pretrained(model.embeddings.word_embeddings.weight[ids].clone())
class Body(torch.nn.Module):
    def __init__(self): super().__init__(); self.model = model
    def forward(self, input_ids, attention_mask, token_type_ids): return self.model(input_ids=input_ids, attention_mask=attention_mask, token_type_ids=token_type_ids).last_hidden_state
with tempfile.TemporaryDirectory() as work:
    sample = torch.tensor([[at[i] for i in original.encode("query: sao em bị vắng").ids]])
    names = ["input_ids", "attention_mask", "token_type_ids"]
    torch.onnx.export(Body(), (sample, torch.ones_like(sample), torch.zeros_like(sample)), f"{work}/full.onnx", input_names=names, output_names=["last_hidden_state"],
                      dynamic_axes={**{n: {0: "b", 1: "n"} for n in names}, "last_hidden_state": {0: "b", 1: "n"}}, opset_version=17, dynamo=False)
    quantize_dynamic(f"{work}/full.onnx", str(target / "model.onnx"), weight_type=QuantType.QInt8, per_channel=True, reduce_range=False, extra_options={"DefaultTensorType": 1})
print(len(ids), "token,", (target / "model.onnx").stat().st_size, "byte")
