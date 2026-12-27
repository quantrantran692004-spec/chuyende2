/**
 * Đôi tay của trợ lý: chạy một công cụ, giữ lại để xác nhận khi cần, nhớ những gì đã làm trong lượt này.
 * Bộ não tự chạy (brain/) và mô hình AI ngoài (agent.ts) dùng chung nên quyền và thẻ xác nhận luôn giống nhau.
 */
import { HttpError } from "@/lib/auth/current-user";
import { holdPlan, runPlan } from "@/lib/chatbot/actions";
import type { AccountBatch } from "@/lib/chatbot/accounts";
import type { AssistantContext } from "@/lib/chatbot/context";
import { cleanArgs, type Link, type Plan, type Tool } from "@/lib/chatbot/tool";

/** Một dòng gửi về trình duyệt. */
export type AgentEvent =
  | { type: "step"; label: string }
  | { type: "confirm"; token: string; title: string; details: string[]; danger: boolean; passwordFor?: string; accounts?: AccountBatch }
  | { type: "changed" }
  | { type: "done"; text: string; links: Link[]; /** Câu trả lời bấm sẵn. */ choices?: string[]; upload?: "student" | "lecturer"; keepList?: boolean; replaces?: boolean; /** Ai trả lời, khi không phải trợ lý trong web. */ by?: string; /** Mạch chuyện đang dở, trình duyệt gửi lại ở câu sau. */ memory?: unknown }
  | { type: "error"; message: string };

const MAX_TOOL_CALLS = 30;
/** Quá số này trong một lượt thì coi là sửa hàng loạt, phải xác nhận. */
const FREE_CHANGES = 5;
const MAX_OUTPUT_CHARS = 14_000;

function shorten(output: unknown) {
  const text = JSON.stringify(output);
  return text.length <= MAX_OUTPUT_CHARS ? output : { bi_cat: true, luu_y: "Kết quả quá dài nên chỉ còn phần đầu. Lọc hẹp hơn nếu cần đủ.", phan_dau: text.slice(0, MAX_OUTPUT_CHARS) };
}

export type Used = { output: any; failed?: boolean; error?: HttpError };

export class Hands {
  private readonly links = new Map<string, Link>();
  /** Kết quả các việc đã xin làm trong lượt này, để gọi lặp thì không làm hai lần. */
  private readonly requested = new Map<string, unknown>();
  private readonly finished: string[] = [];
  private readonly byName: Map<string, Tool>;
  private changes = 0;
  private used = 0;
  private held = 0;

  constructor(private readonly ctx: AssistantContext, tools: Tool[], private readonly emit: (event: AgentEvent) => void, private readonly whole = false) {
    this.byName = new Map(tools.map(tool => [tool.name, tool]));
  }

  get busy() { return this.finished.length > 0 || this.held > 0; }
  get allLinks() { return [...this.links.values()]; }

  private async change(plan: Plan, ask: boolean): Promise<unknown> {
    if (ask || plan.confirm || plan.passwordFor || plan.accounts || this.ctx.tainted || this.changes >= FREE_CHANGES) {
      const token = await holdPlan(this.ctx.user.id, plan);
      this.held++;
      this.emit({ type: "confirm", token, title: plan.title, details: plan.details ?? [], danger: !!plan.danger, passwordFor: plan.passwordFor, accounts: plan.accounts });
      return { cho_xac_nhan: true, viec: plan.title, ...(plan.note ? { ghi_chu: plan.note } : {}), ...(plan.passwordFor || plan.accounts?.people.some(p => !p.keeps) ? { the_se_hien_mat_khau_tam: true } : {}) };
    }
    this.changes++;
    const result = await runPlan(plan);
    if (!result.ok) return { loi: result.message, ...(result.failures.length ? { chi_tiet: result.failures } : {}) };
    this.finished.push(`${plan.title}: ${result.message}`);
    for (const link of result.links) this.links.set(link.href, link);
    this.emit({ type: "changed" });
    return { da_lam: plan.title, ket_qua: result.message, chi_tiet: plan.details, ...(result.failures.length ? { khong_lam_duoc: result.failures } : {}) };
  }

  /** `ask`: luôn hiện thẻ xác nhận, kể cả việc nhỏ. */
  async use(call: { name: string; args: unknown }, ask = false): Promise<Used> {
    const tool = this.byName.get(call.name);
    try {
      if (!tool) throw new HttpError(404, "Không có công cụ này.");
      if (++this.used > MAX_TOOL_CALLS) throw new HttpError(429, "Đã làm quá nhiều bước trong một lượt. Dừng lại và báo phần đã xong.");
      const args = cleanArgs(tool.fields, tool.required ?? [], call.args);
      this.emit({ type: "step", label: tool.step });
      if (tool.kind === "read") {
        const found = await tool.run(this.ctx, args);
        if (tool.untrusted) this.ctx.tainted = true;
        return { output: this.whole ? found : shorten(found) };
      }
      const same = tool.name + JSON.stringify(args);
      if (this.requested.has(same)) return { output: { da_xu_ly_truoc_do: this.requested.get(same) } };
      const plan = await tool.plan(this.ctx, args);
      let output: unknown;
      if ("already" in plan) {
        for (const link of plan.links ?? []) this.links.set(link.href, link);
        output = plan.already;
      } else output = await this.change(plan, ask);
      const failed = !!(output as { loi?: string } | null)?.loi;
      if (!failed) this.requested.set(same, output);
      return { output, failed };
    } catch (error) {
      if (error instanceof HttpError) return { output: { loi: error.message }, failed: true, error };
      console.error("Trợ lý: lỗi công cụ", call.name, error instanceof Error ? error.name : (error as { code?: string })?.code ?? "database");
      return { output: { loi: "Không tải được dữ liệu cho bước này." }, failed: true };
    }
  }

  /** Hết giờ hoặc nhà cung cấp lỗi giữa chừng: việc đã làm rồi thì phải nói ra, không để người dùng làm lại lần nữa. */
  partial(reason: string) {
    const pending = this.held ? "\nCòn việc đang chờ bạn bấm xác nhận ở trên." : "";
    return { text: `${this.finished.length ? "Đã làm:\n" + this.finished.map(line => "- " + line).join("\n") + "\n\n" : ""}${reason}${pending}`, links: this.allLinks };
  }
}
