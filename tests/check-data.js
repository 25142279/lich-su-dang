// ==================== Kiểm tra chất lượng dữ liệu (Node thuần) ====================
// Nạp 3 file data, chạy trong sandbox vm, kiểm tra cấu trúc + nội dung + phân bố.
const fs = require("fs");
const vm = require("vm");
const path = require("path");

const DIR = path.join(__dirname, "..", "assets", "data");
const files = ["handbook.js", "questions-base.js", "questions-ext.js"];
const code = files.map((f) => fs.readFileSync(path.join(DIR, f), "utf8")).join("\n")
  + "\n;globalThis.__D={HANDBOOK,BASE_QUESTIONS,EXT_QUESTIONS};";
const ctx = {};
vm.createContext(ctx);
vm.runInNewContext(code, ctx);
const { HANDBOOK, BASE_QUESTIONS, EXT_QUESTIONS } = ctx.__D;
const ALL = [...BASE_QUESTIONS, ...EXT_QUESTIONS];

const errors = [], warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);
const head = (m, n = 20) => m.length <= n ? m.join("\n") : m.slice(0, n).join("\n") + `\n... và ${m.length - n} nữa`;

// Chuẩn hóa: bỏ dấu tiếng Việt, đ→d, lowercase, gộp khoảng trắng, bỏ dấu câu cuối
const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().replace(/\s+/g, " ").trim()
  .replace(/[.,;:!?]+$/, "");

// ---------- 1+2. Cấu trúc & trường ----------
const ids = new Set();
const blockC = { 1: 0, 2: 0, 3: 0 }, lvlC = { 0: 0, 1: 0, 2: 0 }, refC = {};
for (const q of ALL) {
  const id = Array.isArray(q) ? q[0] : "?";
  if (!Array.isArray(q) || q.length !== 8) { err(`${id}: không phải mảng 8 phần tử`); continue; }
  if (!/^Q\d+$/.test(id)) err(`${id}: ID sai định dạng (Q + số)`);
  if (ids.has(id)) err(`${id}: ID trùng lặp`); ids.add(id);
  if (!(BASE_QUESTIONS.includes(q) ? /^Q(0[1-9]|[1-6]\d|7[0-5])$/.test(id) : /^Q(7[6-9]|[89]\d|1\d\d|200)$/.test(id)))
    err(`${id}: nằm sai file (BASE=Q01–Q75, EXT=Q76–Q200)`);
  const [_, block, level, refId, question, options, ans, exp] = q;
  if (![1, 2, 3].includes(block)) err(`${id}: block=${block} không thuộc {1,2,3}`);
  if (![0, 1, 2].includes(level)) err(`${id}: level=${level} không thuộc {0,1,2}`);
  if (!HANDBOOK.some((h) => h.id === refId)) err(`${id}: refId=${refId} không có trong HANDBOOK`);
  if (typeof question !== "string" || !question.trim()) err(`${id}: câu hỏi rỗng`);
  if (!Array.isArray(options) || options.length !== 4) err(`${id}: đáp án không đúng 4 phần tử`);
  else options.forEach((o, i) => { if (typeof o !== "string" || !o.trim()) err(`${id}: đáp án ${i} rỗng`); });
  if (!Number.isInteger(ans) || ans < 0 || ans > 3) err(`${id}: ans=${ans} không phải số nguyên 0..3`);
  if (typeof exp !== "string" || !exp.trim()) err(`${id}: giải thích rỗng`);
  if (options?.[ans] === "" || options?.[ans] == null) err(`${id}: đáp án đúng rỗng`);
  if (block in blockC) blockC[block]++;
  if (level in lvlC) lvlC[level]++;
  if (HANDBOOK.some((h) => h.id === refId)) refC[refId] = (refC[refId] || 0) + 1;
}

// ---------- 3. Chất lượng nội dung ----------
// 3a. Đáp án trùng nhau trong 1 câu (sau chuẩn hóa) → ERROR
const seenQ = new Map();
for (const q of ALL) {
  const id = q[0];
  const opts = Array.isArray(q[6]) ? q[6] : [];
  const n = opts.map((o) => (typeof o === "string" ? norm(o) : ""));
  for (let i = 0; i < n.length; i++)
    for (let j = i + 1; j < n.length; j++)
      if (n[i] && n[i] === n[j]) err(`${id}: đáp án ${i} và ${j} trùng nhau`);
  // 3b. Câu hỏi trùng nhau (chuẩn hóa) → ERROR
  const k = norm(q[5]);
  if (seenQ.has(k)) err(`${id}: câu hỏi trùng với ${seenQ.get(k)}`);
  else seenQ.set(k, id);
}

// ---------- 4. Phân bố ----------
const dist = [
  ["Tổng số câu", ALL.length, 200],
  ["Khối 1", blockC[1], 62], ["Khối 2", blockC[2], 70], ["Khối 3", blockC[3], 68],
  ["Nhớ (0)", lvlC[0], 111], ["Hiểu (1)", lvlC[1], 57], ["Vận dụng (2)", lvlC[2], 32],
];
for (let i = 1; i <= 15; i++) {
  const sid = "s" + String(i).padStart(2, "0");
  const expect = i === 1 ? 6 : i === 13 || i === 15 ? 13 : 14;
  dist.push([sid, refC[sid] || 0, expect]);
}
console.log("\n=== PHÂN BỐ (thực tế vs README) ===");
for (const [name, actual, expect] of dist) {
  const ok = actual === expect;
  console.log(`${ok ? "  " : "✗ "} ${name.padEnd(14)} ${String(actual).padStart(4)} / ${expect}`);
  if (!ok) err(`Phân bố ${name}: thực tế ${actual}, kỳ vọng ${expect}`);
}

// ---------- 5. Handbook ----------
if (HANDBOOK.length !== 15) err(`HANDBOOK: ${HANDBOOK.length} mục, kỳ vọng 15`);
const hIds = new Set();
for (let i = 0; i < HANDBOOK.length; i++) {
  const h = HANDBOOK[i];
  const sid = "s" + String(i + 1).padStart(2, "0");
  if (h.id !== sid) err(`HANDBOOK vị trí ${i}: id=${h.id}, kỳ vọng ${sid}`);
  if (hIds.has(h.id)) err(`HANDBOOK: id ${h.id} trùng`); hIds.add(h.id);
  if (![1, 2, 3].includes(h.b)) err(`${h.id}: b=${h.b} không thuộc {1,2,3}`);
  if (!h.t || !String(h.t).trim()) err(`${h.id}: tiêu đề rỗng`);
  if (!Array.isArray(h.pts) || h.pts.length < 1) err(`${h.id}: pts phải là mảng ≥1 phần tử`);
  else h.pts.forEach((p, j) => { if (typeof p !== "string" || !p.trim()) err(`${h.id}: pts[${j}] rỗng`); });
  if (!h.trap || !String(h.trap).trim()) err(`${h.id}: trap rỗng`);
}
const bCount = { 1: 0, 2: 0, 3: 0 };
HANDBOOK.forEach((h) => { if (h.b in bCount) bCount[h.b]++; });
for (const b of [1, 2, 3]) if (bCount[b] !== 5) err(`HANDBOOK khối ${b}: ${bCount[b]} mục, kỳ vọng 5`);

// ---------- 6. Tổng kết ----------
console.log(`\n=== TỔNG KẾT ===`);
console.log(`Số câu: ${ALL.length} | Chuyên đề: ${HANDBOOK.length}`);
console.log(`ERROR: ${errors.length} | WARN: ${warns.length}`);
if (errors.length) { console.log(`\n--- ERROR (${errors.length}) ---\n${head(errors)}`); }
if (warns.length) { console.log(`\n--- WARN (${warns.length}) ---\n${head(warns)}`); }
if (errors.length) process.exit(1);
console.log(`\n✅ Dữ liệu hợp lệ (200 câu, 15 chuyên đề)`);
