/** npm run model:data -- <tệp.json>. Ghi câu dạy và câu đo cho train.py. Bộ 9 chỉ để đo, train.py và xuat.py không học từ đó. */
import { writeFileSync } from "node:fs";
import { bank, cover } from "@/lib/chatbot/brain/semantic/bank";
import { situations } from "@/lib/chatbot/brain/situations";
import { strange as s1 } from "../../tests/cau-la/1";
import { strange as s2 } from "../../tests/cau-la/2";
import { strange as s3 } from "../../tests/cau-la/3";
import { strange as s4 } from "../../tests/cau-la/4";
import { situations as five } from "../../tests/cau-la/5";
import { situations as six } from "../../tests/cau-la/6";
import { situations as seven } from "../../tests/cau-la/7";
import { situations as eight } from "../../tests/cau-la/8";
import { situations as nine, others } from "../../tests/cau-la/9";

const label = (rows: [string, string, RegExp][]) => rows.map(([role, text, wanted]) => ({
  role, text, items: situations.flatMap((item, i) => item.roles.some(r => r === role) && wanted.test(item.text) ? [i] : []),
}));
const jobs = [s1, s2, s3, s4].flatMap(set => Object.entries(set).flatMap(([job, byRole]) => Object.entries(byRole).flatMap(([who, list]) =>
  list.map(text => ({ job, text: cover(text), roles: who === "staff" ? ["lecturer", "admin"] : [who] })))));
writeFileSync(process.argv.at(-1)!, JSON.stringify({
  rows: bank().map(({ text, roles, item, job }) => ({ text, roles, item: item ? situations.indexOf(item) : null, job: job ?? null })),
  five: label(five), six: label(six), seven: label(seven), eight: label(eight), nine: label(nine),
  others: others.map(([role, text]) => ({ role, text, items: [] })), jobs,
}));
