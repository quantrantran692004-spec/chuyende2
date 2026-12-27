/** Những câu không cần tra dữ liệu: chào hỏi, chỉ đường tới trang, giải thích quy định và cách dùng web. */
import type { UserRole } from "@/lib/auth/current-user";
import { type Query, skills } from "@/lib/chatbot/brain/skills";
import { w } from "@/lib/chatbot/brain/sentence";
import { EVERYONE, STAFF } from "@/lib/chatbot/tool";
import { classPageHref, classPages } from "@/lib/common/class-menu";
import { formatDate, formatTime, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";

export type Said = { text: string; links?: { label: string; href: string }[]; choices?: string[]; /** Câu trả lời soạn sẵn cho một câu hỏi: có AI ngoài thì để AI trả lời, dùng câu này làm ghi chú. */ fact?: true; /** Kèm nút chọn file danh sách và tải file mẫu cho loại tài khoản này. */ upload?: "student" | "lecturer" };

/** Trang trong web, theo chữ người dùng hay gọi. */
const PAGES: [roles: UserRole[], words: string, label: string, href: string][] = [
  [["admin"], "tong quan|quan tri|trang chu", "Tổng quan", "/quan-tri"], [["lecturer", "student"], "trang chu|hom_nay", "Hôm nay", "/trang-chu"],
  [["admin"], "thao tac|nhat_ky giang_vien", "Thao tác của giảng viên", "/quan-tri/nhat-ky?tab=giang-vien"], [["admin"], "nhat_ky", "Nhật ký quét mã", "/quan-tri/nhat-ky"], [["admin"], "cau hinh ai|key|ai", "Cấu hình AI", "/quan-tri/ai"], [["admin"], "du_lieu mau", "Dữ liệu mẫu", "/quan-tri/du-lieu-mau"],
  [["admin"], "nhap excel|nhap file|import|nhap danh_sach", "Thêm nhiều sinh viên", "/quan-tri/sinh-vien/them-nhieu"], [["admin"], "vang qua|canh bao|chuyen_can", "Sinh viên vắng quá 20%", "/quan-tri/chuyen-can"], [["admin"], "gui thong_bao", "Gửi thông báo", "/quan-tri/thong-bao"],
  [["admin"], "phong", "Phòng học", "/quan-tri/danh-muc?tab=phong"], [["admin"], "hoc_ky", "Học kỳ", "/quan-tri/danh-muc?tab=hoc-ky"], [["admin"], "danh muc|hoc_phan|mon", "Danh mục", "/quan-tri/danh-muc"], [["admin"], "he thong", "Hệ thống", "/quan-tri/he-thong"], [["admin"], "tao lop", "Tạo lớp học phần", "/quan-tri/lop"], [["admin"], "sinh_vien", "Sinh viên", "/quan-tri/sinh-vien"], [["admin"], "giang_vien", "Giảng viên", "/quan-tri/giang-vien"],
  [["student"], "quet|quet ma|camera", "Quét mã QR", "/diem-danh/quet"], [["student"], "lich_thi", "Lịch thi", "/ca-nhan/lich-thi"], [["student"], "chuyen_can|diem_danh|nhat_ky|vang", "Chuyên cần cả kỳ", "/diem-danh/lich-su"], [["student"], "diem|bang diem|ket qua", "Bảng điểm", "/ca-nhan/ket-qua"], [["student"], "thiet_bi|may", "Thiết bị điểm danh", "/ca-nhan/thiet-bi"], [["student"], "lop|mon", "Lớp của tôi", "/lop"],
  [STAFF, "duyet diem_danh|duyet|cho_duyet|nghi_ngo|(?:anh|hinh)(?: \\S+)? (?:quet|diem_danh|chup)|quet", "Duyệt điểm danh", "/giang-vien/duyet"], [STAFF, "tao buoi|qr|diem_danh", "Mở buổi điểm danh", "/giang-vien/buoi/moi"], [EVERYONE, "bai_tap|bai", "Bài tập", "/bai-tap"], [EVERYONE, "lich_hoc|lich", "Lịch", "/thoi-khoa-bieu"], [EVERYONE, "thong_bao", "Thông báo", "/thong-bao"], [EVERYONE, "ho_so|ca nhan|anh dai dien", "Hồ sơ cá nhân", "/ca-nhan/ho-so"], [EVERYONE, "mat_khau", "Đổi mật khẩu", "/doi-mat-khau"], [STAFF, "lop", "Danh sách lớp", "/giang-vien/lop"],
];

/** Trang con của một lớp: chữ người dùng hay gọi, ứng với mục trong lib/common/class-menu.ts. Mục cụ thể đứng trước. */
const CLASS_WORDS: [words: string, key: string][] = [
  ["lich_thi", "lich-thi"], ["lich_hoc|lich", "lich-hoc"], ["gui thong_bao|soan thong_bao", "soan"], ["thong_bao", "da-gui"], ["them sinh_vien|nhap excel|nhap danh_sach|nhap sinh_vien", "them"], ["don|xin_phep|don nghi", "don-nghi"], ["duyet diem_danh|duyet|cho_duyet|nghi_ngo|(?:anh|hinh)(?: \\S+)? (?:quet|diem_danh|chup)|doi chieu", "duyet"], ["yeu cau", "yeu-cau"],
  ["nhap diem", "nhap-diem"], ["diem|so_ diem|bang diem", "so-diem"], ["giao bai|giao bai_tap", "giao-bai"], ["bai_tap|bai", "bai-da-giao"], ["chuyen_can|bang diem_danh|so_ diem_danh", "chuyen-can"], ["buoi|diem_danh|qr", "buoi"], ["sinh_vien|danh_sach", "danh-sach"], ["luu_tru|xoa lop", "luu-tru"], ["thiet lap|cai dat|thong tin", "thong-tin"],
];

/** Hỏi đáp về quy định và sự cố hay gặp. Điều kiện đầu tiên khớp thì trả lời. */
const ANSWERS: [roles: UserRole[], on: (h: (source: string) => boolean) => boolean, text: string, links?: Said["links"]][] = [
  [EVERYONE, h => h("quen|mat|khong nho") && h("mat_khau") && h("toi|minh|em|quen mat_khau|lam_sao") && !h("\\{nguoi\\}|cho ban|cho sinh_vien|cap_lai cho"), "Ở màn đăng nhập bấm **Quên mật khẩu**, web gửi đường dẫn đặt lại vào email của bạn. Không nhận được thư thì nhờ giảng viên hoặc quản trị cấp lại mật khẩu tạm.", [{ label: "Quên mật khẩu", href: "/quen-mat-khau" }]],
  [EVERYONE, h => h("doi|sua|thay|dat") && h("mat_khau") && !h("\\{nguoi\\}|cho|cua ban|sinh_vien|giang_vien|chua doi|ai"), "Mật khẩu của bạn thì bạn tự đổi ở trang này, mình không bao giờ hỏi mật khẩu trong chat.", [{ label: "Đổi mật khẩu", href: "/doi-mat-khau" }]],
  [EVERYONE, h => h("doi|sua|thay|cap nhat|tai|them|up") && h("anh dai dien|avatar|anh ca nhan|anh ho_so|anh the|anh cua toi|anh toi"), "Mở Hồ sơ cá nhân rồi bấm vào ảnh để đổi.", [{ label: "Hồ sơ cá nhân", href: "/ca-nhan/ho-so" }]],
  [["student"], h => h("tai_sao|sao|the_nao|la gi|la sao|nghia la") && h("cho_duyet|nghi_ngo"), "Lượt quét chờ duyệt khi web chưa đối chiếu được chắc chắn: ở xa phòng học, không bật vị trí, không dùng wifi trường hoặc máy khác máy đã gắn. Giảng viên xem rồi quyết định, bạn không cần quét lại."],
  [["student"], h => h("khong|loi|bi loi|hong|tai_sao") && h("quet|camera|qr|vi tri|gps|diem_danh duoc|check in"), "Thử lần lượt: dùng đúng máy và trình duyệt đã gắn, cho phép camera và vị trí, không dùng chế độ ẩn danh, bật wifi trường nếu lớp yêu cầu, rồi quét lại vì mã đổi liên tục. Vẫn không được thì báo giảng viên ghi tay ngay trong buổi.", [{ label: "Quét mã QR", href: "/diem-danh/quet" }, { label: "Thiết bị điểm danh", href: "/ca-nhan/thiet-bi" }]],
  [["student"], h => h("doi|mua|thay|mat|hong|dung") && h("dien_thoai|may|thiet_bi|may moi") && h("lam_sao|the_nao|phai lam gi|lam gi|sao"), "Gửi yêu cầu đổi máy kèm lý do ngay ở đây. Thầy cô duyệt xong thì mở Thiết bị điểm danh trên máy mới và bấm gắn, từ đó quét bình thường.", [{ label: "Thiết bị điểm danh", href: "/ca-nhan/thiet-bi" }]],
  [["student"], h => h("(?:huy|rut|xoa|bo|thu_hoi)(?: \\S+){0,2} (?:don|yeu cau)") && h("xin_phep|phep|nghi|vang") && !h("lop|\\{lop\\}"), "Đơn đã gửi thì web chưa cho rút lại. Bạn nhắn thầy cô từ chối đơn đó giúp; muốn xem đơn đang ở đâu thì nhắn “Đơn của tôi duyệt chưa?”."],
  [["admin"], h => h("(?:tao|mo|them|lap)(?: them)? (?:[2-9]|\\d\\d|nhieu|may|hang loat|loat)(?: cai)? lop") && !h("qr|diem_danh|lich"), "Mình tạo từng lớp một, ví dụ “Tạo lớp WEB04 môn Lập trình web giao cô Hà”. Tạo nhiều lớp cùng lúc thì nhập từ file Excel nhanh hơn.", [{ label: "Tạo nhiều lớp", href: "/quan-tri/lop/them-nhieu" }]],
  [["student"], h => h("rut|roi|huy|bo|thoat|xoa") && h("(?:rut|roi|thoat|bo|huy)(?: \\S+){0,3} (?:lop|mon|\\{lop\\})") && !h("don|bai|yeu cau|lich"), "Bạn không tự rời lớp được, việc này giảng viên của lớp hoặc quản trị làm. Bạn nhắn thầy cô phụ trách lớp nhé.", [{ label: "Lớp của tôi", href: "/lop" }]],
  [["admin"], h => h("(?:them|tao|mo|lap)(?: \\S+){0,2} hoc_ky") && !h("lop|\\{lop\\}|luu_tru|khoi_phuc|lich"), "Học kỳ không phải tạo riêng: khi tạo lớp bạn ghi tên học kỳ mới, web sẽ có học kỳ đó. Ví dụ nhắn “Tạo lớp CS201 môn Toán học kỳ HK2 2026-2027”.", [{ label: "Học kỳ", href: "/quan-tri/danh-muc?tab=hoc-ky" }]],
  [["student"], h => h("gan|dang_ky|them|lien ket") && h("thiet_bi|dien_thoai|may|may moi"), "Mở Thiết bị điểm danh bằng chính điện thoại sẽ dùng để quét rồi bấm gắn. Mỗi tài khoản chỉ một máy; đổi máy thì gửi yêu cầu gỡ máy cũ.", [{ label: "Thiết bị điểm danh", href: "/ca-nhan/thiet-bi" }]],
  [["student"], h => !h("doi|thiet_bi|dien_thoai") && h("diem_danh ho|quet ho|diem_danh giup|quet giup|diem_danh thay"), "Mỗi người phải tự quét bằng máy của mình, mình không điểm danh hộ được.", [{ label: "Quét mã QR", href: "/diem-danh/quet" }]],
  [EVERYONE, h => h("cam thi|bao_nhieu buoi thi_? (?:bi |duoc )?|duoc (?:vang|nghi) (?:may|bao_nhieu|toi_da)|(?:vang|nghi) (?:may|bao_nhieu)(?: buoi)? (?:thi_?|la) |(?:vang|nghi) (?:may|bao_nhieu) buoi (?:thi_?|la|moi|se) (?:bi )?cam thi|20 %|qua 20") && h("cam thi|bi|duoc|quy dinh|tinh the_nao|la gi|toi_da") && !h("ai|danh_sach|\\{nguoi\\}|nhung"), "Vắng không phép quá **20%** số buổi đã chốt thì web cảnh báo. Buổi có phép không tính là vắng. Có cấm thi hay không là do giảng viên và nhà trường quyết định."],
  [EVERYONE, h => h("tinh|cong thuc|cach tinh|he so|trong so|phan tram") && h("diem|qua_trinh|tong ket|chuyen_can") && h("the_nao|lam_sao|cach|cong thuc|ra sao|gi|bao_nhieu|he so|trong so"), "Điểm chuyên cần = tỷ lệ buổi không vắng × 10. Quá trình = (chuyên cần + 2 × trung bình các bài kiểm tra) / 3. Tổng kết = 30% quá trình + 70% thi. Từ 8,5 là A, 7 là B, 5,5 là C, 4 là D, dưới 4 là không đạt."],
  [EVERYONE, h => h("chong gian lan|gian lan|chong quet ho|chong diem_danh ho|bao mat|an toan") && h("the_nao|lam_sao|cach|gi|ra sao|co|khong"), "Mã QR đổi sau vài giây nên chụp gửi cho nhau không dùng được. Mỗi tài khoản gắn một máy, lượt quét được đối chiếu vị trí và wifi, có ảnh chụp lúc quét; lượt đáng ngờ chuyển cho giảng viên duyệt."],
  [STAFF, h => h("khong co dien_thoai|khong mang dien_thoai|het pin|quen dien_thoai|hong dien_thoai|khong quet duoc|chua co tai_khoan"), "Bạn nhắn: “Ghi Lan có mặt buổi hôm nay lớp CS101”, hoặc bấm ghi tay trong Bảng điểm danh của buổi. Người chưa có tài khoản thì gửi yêu cầu ngoài danh sách từ trang quét, bạn duyệt sau."],
  [STAFF, h => h("nhap|import|them") && h("excel|file") && h("sinh_vien|danh_sach|lop|diem"), "Gửi thẳng file Excel vào đây (bấm biểu tượng kẹp giấy) hoặc dán danh sách, mỗi dòng một người. Mình kiểm tra từng dòng, báo dòng sai, rồi tạo tài khoản, thêm vào lớp hoặc nhập điểm theo đúng câu bạn nhắn kèm.", [{ label: "Danh sách lớp", href: "/giang-vien/lop" }]],
  [["lecturer"], h => h("(?:tao|mo|lap|them)(?: (?:cho|toi|mot|1|moi|them|giup|cai|gium|minh|em|dum))* (?:lop|\\{lop\\})") && !h("gia_han|phut|si_so|qr|diem_danh|bai|bai_tap|lich|lich_hoc|lich_thi|thong_bao|buoi|sinh_vien|\\{nguoi\\}|phong|\\{email\\}|lai|\\S*\\d{6,}|tai_khoan|diem|thi|vao|ban"), "Lớp học phần do quản trị tạo và giao cho bạn. Khi đã có lớp, bạn quản lý toàn bộ: sinh viên, điểm danh, điểm, bài tập, lịch, thông báo.", [{ label: "Lớp của tôi", href: "/giang-vien/lop" }]],
  [["admin"], h => h("key|api|grok|openai|gemini|claude|chatgpt|gpt") , "Mình chạy được ngay trong web, không cần key. Có key thì câu hỏi do AI ngoài trả lời, key lỗi hay hết lượt thì mình tự trả lời; dán key của Grok, OpenAI, Claude hoặc Gemini ở Cấu hình AI.", [{ label: "Cấu hình AI", href: "/quan-tri/ai" }]],
  [EVERYONE, h => h("key|api|grok|openai|gemini|claude|chatgpt|gpt"), "Mình chạy được ngay trong web, không cần key. Có key thì câu hỏi do AI ngoài trả lời, key lỗi hay hết lượt thì mình tự trả lời; muốn gắn thì bấm biểu tượng chìa khóa ở trên."],
  [["admin"], h => h("du_lieu mau"), "Dữ liệu mẫu chỉ dùng để chạy thử khi cơ sở dữ liệu còn trống, nên mình chỉ mở trang cho bạn.", [{ label: "Dữ liệu mẫu", href: "/quan-tri/du-lieu-mau" }]],
  [["lecturer"], h => h("mo_khoa|khoa|dinh chi") && h("tai_khoan") && !h("khoa_"), "Khóa và mở khóa tài khoản là việc của quản trị. Bạn có thể gỡ sinh viên khỏi lớp mình dạy."],
  [["student"], h => h("(?:sua|doi|cap nhat)") && h("ngay_sinh|ho ten|ten|ma sinh_vien|email|sdt_|ho_so|thong tin|lop hanh chinh") && !h("bai|lop"), "Thông tin hồ sơ do giảng viên hoặc quản trị sửa, bạn nhắn thầy cô phụ trách lớp. Bạn tự đổi được ảnh và mật khẩu.", [{ label: "Hồ sơ cá nhân", href: "/ca-nhan/ho-so" }]],
  [["student"], h => h("(?:sua|nhap|doi|nang|xin|cho)(?: \\S+){0,3} diem") && !h("diem_danh|xem"), "Điểm do giảng viên nhập, mình không sửa được. Thấy sai thì bạn liên hệ giảng viên của lớp."],
  [["student"], h => h("tao|mo|chot|xoa|sua|ghi") && h("qr|buoi|diem_danh|co_mat") && !h("xem"), "Việc này chỉ giảng viên của lớp làm được. Bạn vào điểm danh bằng cách quét mã ở lớp.", [{ label: "Quét mã QR", href: "/diem-danh/quet" }]],
];

export const ONLY_OWN: Said = { text: "Bạn chỉ xem được điểm và chuyên cần của chính mình, không xem được của bạn khác.", choices: ["Điểm của tôi thế nào?", "Tôi vắng mấy buổi rồi?"] };
/** Sinh viên hỏi về người khác. */
const OTHERS = "(?:diem|vang|nghi|chuyen_can|ket qua)(?: \\S+){0,4} (?:cua )?(?:ban|cac ban|ca lop|lop truong)(?! \\S*(?:minh|toi|em))|ai (?:vang|nghi|diem|duoc diem|cao|thap|dung|chua)|(?:ai|ban nao)(?: \\S+){0,3} (?:nhat|qua)|^ban (?!do_)\\S+(?: \\S+){0,4} (?:diem|vang|nghi)";

/** Xem ảnh lúc quét. "anh" còn là đại từ nên phải đi kèm từ chỉ ảnh chụp. */
const PHOTOS = "(?:xem|mo|coi|co|cho)(?: \\S+){0,3} (?:anh|hinh)(?: \\S+){0,3} (?:quet|chup|doi chieu)|(?:anh|hinh) (?:chup|quet|diem_danh|doi chieu|khuon mat|luc quet)|doi chieu (?:anh|khuon mat)";

const HELLO = "xin chao|chao|chao ban|hello|hi|hey|alo|alo alo|e|chao robot|chao tro ly|chao ai";
const COMMANDS = 6;

/** Câu mẫu theo vai trò, để giới thiệu và để gợi ý. */
export const samples = (role: UserRole) => ({
  student: ["Tôi vắng mấy buổi rồi?", "Hôm nay tôi học gì?", "Bài nào sắp hết hạn?", "Điểm của tôi thế nào?", "Xin phép buổi vắng gần nhất vì …", "Gửi yêu cầu vào lớp …"],
  lecturer: ["Tạo mã QR điểm danh lớp …", "Ai nghỉ quá 2 buổi?", "Có việc nào đang chờ tôi duyệt?", "Gửi thông báo lớp …: …", "Nhập điểm thi lớp …: Lan 8, Minh 7,5", "Tải bảng điểm lớp … ra Excel"],
  admin: ["Tổng quan hôm nay", "Toàn trường ai vắng quá 20%?", "Lớp nào chưa có lịch học?", "Tạo mã QR điểm danh lớp …", "Tạo tài khoản sinh viên …", "Gửi thông báo toàn trường: …"],
})[role].slice(0, COMMANDS);

const link = (href: string, lop?: string) => href.includes("{lop}") ? lop ? href.replace("{lop}", lop) : href.startsWith("/bai-tap") ? "/bai-tap" : "/giang-vien/lop" : href;

/** Câu hỏi cách làm: "làm sao để…", "cách…", "có xóa được lớp không". */
export const asksHow = (q: Query) => w("lam_sao|huong_dan|cach|chi_? cach|chi_? (?:toi|minh|em)|muon .* (?:thi_|phai|can) (?:lam|the_nao|gi|vao)|o_dau|cho_? nao|co .* duoc (?:lop|bai|buoi|diem|khong ai|sinh_vien).* khong").test(q.head) && (w("(?:trang|muc|link) .*o_dau").test(q.head) || !w("(?:hoc|thi|day|phong|lop|buoi)(?: \\{lop\\})? o_dau|hoc cho_? nao|the_nao$").test(q.head));

export function guide(q: Query, options: { lop?: string; picked?: string }): Said | null {
  const h = (source: string) => w(source).test(q.head), role = q.role, t = q.head.replace(/ [!?.,]+$/g, "").trim();
  if (new RegExp(`^(?:${HELLO})(?: (?:ban|robot|em|bot|tro ly|nhe|a|oi))*$`).test(t)) return { text: "Chào bạn, mình là trợ lý của web điểm danh. Bạn cần làm gì cứ nhắn, ví dụ:", choices: samples(role) };
  if (/^(?:cam on|thank|thanks|tks|ok|oke|okay|tot|hay qua|gioi|gioi qua|duoc roi|the thoi_?|xong roi|ngon|tuyet|good)(?: (?:ban|nhe|nhieu|em|robot|qua|roi|minh|a|lam))*$/.test(t)) return { text: "Không có gì, cần gì cứ nhắn mình." };
  if (/^(?:tam biet|bye|bye bye|pp)/.test(t)) return { text: "Tạm biệt bạn." };
  if (h("ban (?:la ai|la gi|ten gi|lam duoc (?:gi|nhung gi|viec gi)|biet lam gi|giup (?:toi )?(?:duoc )?(?:nhung )?(?:gi|toi gi|viec gi)|co the (?:lam|giup)(?: duoc)?(?: nhung)? gi)|lam duoc (?:nhung )?gi|co chuc nang gi|(?:nhung |cac )?chuc nang(?: nao| gi)?|tro giup|help|menu|giup (?:duoc )?gi|biet lam (?:nhung )?gi|co the giup gi|nhung viec gi")) return overview(role);
  if (/^(?:bay gio |gio )?(?:la )?(?:may_gio|hom_nay (?:la )?(?:ngay (?:bao_nhieu|may|gi)|thu may)|hom_nay ngay may|ngay may|thu may)(?: roi| hom_nay)?$/.test(t)) return { text: `Bây giờ là ${formatTime(q.now)}, ${WEEKDAY_NAMES[getVietnameseWeekday(q.now)]} ngày ${formatDate(q.now)}.` };
  if (/^(?:xac nhan|dong_y|lam di|co|u|uh|yes|dung__?|duyet|chap_nhan)(?: di| nhe| luon)?$/.test(t)) return { text: "Nếu có thẻ xác nhận ở trên thì bạn bấm **Xác nhận** ngay trên thẻ nhé. Việc cần xác nhận mình không tự làm khi chỉ nhắn chữ." };

  const how = asksHow(q);
  if (role === "student" && h("sdt_|dien_thoai|email|lien he") && h("thay|co|giang_vien|gv")) return { text: "Web không hiện số điện thoại hay email của thầy cô. Tên giảng viên từng lớp có ở Lớp của tôi; việc cần duyệt thì gửi đơn ngay trên web, thầy cô sẽ thấy.", links: [{ label: "Lớp của tôi", href: "/lop" }] };
  if (role === "student" && !how && h(OTHERS) && (h("cua (?:ban|cac ban) (?!do_)\\S+") || !h("toi|minh|em|bai|bai_tap|cam thi|duyet"))) return ONLY_OWN;
  const talks = /^(?:gui_thong_bao|thong_bao_truong|sua_thong_bao|sua_thong_bao_truong|giao_bai|nop_bai)$/.test(options.picked ?? "") && !how;
  const review = classPages().find(item => item.key === "duyet")!;
  if (!talks && role !== "student" && (h(PHOTOS) || h("duyet(?: \\S+){0,2} diem_danh|diem_danh cho_duyet") && h("o_dau|cho_? nao|trang|muc|link")))
    return { text: "Ảnh lúc quét nằm cạnh ảnh hồ sơ trong trang Duyệt điểm danh, bạn so rồi bấm duyệt hoặc từ chối tại đó.", links: [options.lop ? { label: review.label, href: classPageHref(options.lop, review) } : { label: review.label, href: "/giang-vien/duyet" }] };
  const known = !talks && ANSWERS.find(([roles, on]) => roles.includes(role) && on(h));
  // Câu giao việc rõ ràng thì để việc đó chạy; chỉ trả lời quy định khi hỏi cách làm, hỏi vì sao, hoặc không có việc nào khớp.
  if (known && (how || !options.picked || h("tai_sao|quy dinh|cong thuc|cach tinh|tinh(?: \\S+){0,3} (?:the_nao|ra sao|lam_sao)|la gi|key|du_lieu mau|(?:bao_nhieu|may)(?: buoi)? (?:thi_?|la|moi|se)(?: bi)? cam|bao_nhieu(?: buoi)? thi_? bi|thi_?(?: \\S+){0,4} (?:the_nao|lam_sao|sao)") || ALWAYS.has(known[2]))) return { text: known[2], links: known[3], fact: true };

  const opening = role === "admin" && h("(?:trang thai|tinh trang|kiem_tra|xem) he thong") || h("(?:mo|vao|den|chuyen den|chuyen sang|dua toi (?:den|toi)|di den|cho toi (?:vao|den))(?: \\S+)? (?:trang|muc|phan|menu|tab)|link|duong dan|o_dau|cho_? nao|trang nao|muc nao") && (h("trang|muc|link|duong dan|menu|tab") || !h("(?:hoc|thi|day|lop|phong)(?: \\{lop\\})? o_dau"));
  if (opening) {
    const tab = options.lop && role !== "student" && (role !== "admin" || h("lop|\\{lop\\}")) && CLASS_WORDS.find(([words]) => h(words));
    if (tab) {
      const page = classPages().find(item => item.key === tab[1])!;
      return { text: `Đây là trang ${page.label} của lớp:`, links: [{ label: page.label, href: classPageHref(options.lop!, page) }] };
    }
    const page = PAGES.find(([roles, words]) => roles.includes(role) && h(words));
    if (page && !(how && options.picked && !h("trang|muc|link|duong dan"))) return { text: `Đây là trang ${page[2]}:`, links: [{ label: page[2], href: page[3] }] };
  }
  if (how && options.picked) {
    const skill = skills.find(item => item.id === options.picked)!;
    return { text: `Bạn chỉ cần nhắn mình: “${skill.say}”.${skill.how ? " Muốn tự làm: " + skill.how[0].toLowerCase() + skill.how.slice(1) : skill.page ? " Muốn tự làm thì mở trang bên dưới." : ""}`,
      links: skill.page ? [{ label: skill.page[0], href: role === "student" && skill.page[1].startsWith("/giang-vien") ? STUDENT_PAGES[skill.page[1].split("/").pop()!] ?? "/lop" : link(skill.page[1], options.lop) }] : undefined, choices: skill.say.includes("…") ? [skill.say] : undefined };
  }
  return null;
}
/** Trang của lớp mà giảng viên dùng, ứng với trang của sinh viên. */
const STUDENT_PAGES: Record<string, string> = { "chuyen-can": "/diem-danh/lich-su", diem: "/ca-nhan/ket-qua", lich: "/thoi-khoa-bieu", "lich-thi": "/ca-nhan/lich-thi", "thong-bao": "/thong-bao" };
/** Các câu này phải trả lời ngay cả khi có việc khác khớp, vì việc đó người hỏi không làm được. */
const ALWAYS = new Set(ANSWERS.filter(([, , text]) => /^(Đơn đã gửi thì|Mình tạo từng lớp|Bạn không tự rời lớp|Lớp học phần do quản trị|Điểm do giảng viên|Việc này chỉ giảng viên|Mỗi người phải tự quét|Khóa và mở khóa|Mật khẩu của bạn|Ở màn đăng nhập|Mở Hồ sơ cá nhân|Gửi thẳng file Excel|Thông tin hồ sơ)/.test(text)).map(([, , text]) => text));

function overview(role: UserRole): Said {
  const lines = {
    student: ["Xem lịch học, lịch thi, điểm, số buổi vắng, bài tập, thông báo", "Xin phép vắng, xin vào lớp, xin đổi máy điểm danh, nộp bài", "Giải thích cách tính điểm, cách quét mã, lỗi hay gặp"],
    lecturer: ["Điểm danh: tạo mã QR, gia hạn, chốt, sửa có mặt hoặc vắng, thống kê ai nghỉ nhiều", "Lớp: thêm, gỡ, sửa sinh viên, duyệt đơn, cấp lại mật khẩu, gỡ máy", "Điểm, bài tập, lịch học, lịch thi, thông báo", "Tải file Excel, tìm phòng trống, xem việc đang chờ"],
    admin: ["Mọi việc của giảng viên ở mọi lớp", "Tạo lớp, phân công giảng viên, tạo và khóa tài khoản", "Phòng, học phần, học kỳ, thông báo toàn trường", "Số liệu toàn trường, nhật ký, file Excel"],
  }[role];
  return { text: "Mình làm được các việc này ngay trong web, bạn cứ nhắn như nói chuyện:\n" + lines.map(line => "- " + line).join("\n"), choices: samples(role) };
}
