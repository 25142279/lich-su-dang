// ==================== 0. TIỆN ÍCH CHUNG ====================
const $ = id => document.getElementById(id);
let toastT = null;
function toast(msg){
  const el = $("toast");
  if(!el) return;
  el.textContent = msg; el.classList.remove("hidden");
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.add("hidden"), 2600);
}
let modalCtx = null;
function showModal(title, html, btns){
  const prevFocus = document.activeElement;
  $("mTitle").textContent = title;
  $("mBody").innerHTML = html;
  const box = $("mBtns"); box.innerHTML = "";
  let cancel = null;
  const close = (fn) => {
    $("mbg").classList.add("hidden");
    modalCtx = null;
    syncQuizTimer();
    if(prevFocus && typeof prevFocus.focus === "function" && document.contains(prevFocus)){
      try{ prevFocus.focus(); }catch(e){}
    }
    if(fn) fn();
  };
  btns.forEach((b, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn " + (b.cls || "");
    btn.textContent = b.text;
    btn.onclick = () => close(b.fn);
    box.appendChild(btn);
    if(i === 0) cancel = () => close(b.fn || null);
  });
  modalCtx = { close: cancel || (() => close(null)) };
  $("mbg").classList.remove("hidden");
  syncQuizTimer();
  const first = box.querySelector("button");
  if(first) first.focus();
}
function closeModalByEsc(){
  if($("mbg").classList.contains("hidden") || !modalCtx) return false;
  modalCtx.close();
  return true;
}
function shuffle(arr){
  const a = arr.slice();
  for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function fmtTime(sec){
  sec = Math.max(0, Math.floor(sec || 0));
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return m + ":" + s;
}
function esc(s){
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
// Chuẩn hóa để tìm kiếm không phân biệt dấu tiếng Việt
function escA(s){
  return esc(s).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function norm(s){
  return String(s == null ? "" : s).toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/\s+/g, " ");
}
function copyText(text){
  const ta = document.createElement("textarea");
  ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try{ ok = document.execCommand("copy"); }catch(e){}
  document.body.removeChild(ta);
  if(!ok && navigator.clipboard){ navigator.clipboard.writeText(text).catch(() => {}); ok = true; }
  toast(ok ? "✅ Đã sao chép Mã Log V4!" : "Hãy bôi đen và Ctrl+C ô Mã Log.");
}

// ==================== 1. TRẠNG THÁI & LƯU TRỮ AN TOÀN ====================
// GIỮ NGUYÊN key cũ để không mất tiến độ đã lưu từ bản 75 câu.
const LS_KEY = "lsd_75_v4_state";
const LVL_NAME = ["Nhớ", "Hiểu", "Vận dụng"];
const BLK_NAME = {1: "K1: Nhập môn & Ch.I", 2: "K2: Ch.II (1945–1975)", 3: "K3: Ch.III (1975–nay)"};
const LETTERS = ["A", "B", "C", "D"];

function defState(){
  return { seen: {}, wrongPool: [], attempts: [], mastered: {}, draft: null, extraQs: [], qstats: {}, daily: {}, aiLog: [] };
}
// Các mốc ôn tập (ms) theo chuỗi đúng liên tiếp — kiểu Leitner nhẹ
const SR_STEPS = [10 * 60 * 1000, 24 * 3600 * 1000, 3 * 24 * 3600 * 1000, 7 * 24 * 3600 * 1000, 21 * 24 * 3600 * 1000];
function todayKey(d){
  d = d || new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function isDue(id, now){
  const s = ST.qstats[id];
  return !!(s && s.n && s.due && s.due <= (now || Date.now()));
}
function studyStreak(){
  let n = 0, d = new Date();
  if(!(ST.daily[todayKey(d)] && ST.daily[todayKey(d)].q > 0)) d.setDate(d.getDate() - 1);
  while(ST.daily[todayKey(d)] && ST.daily[todayKey(d)].q > 0){ n++; d.setDate(d.getDate() - 1); }
  return n;
}
function loadState(){
  try{
    const raw = localStorage.getItem(LS_KEY);
    if(!raw) return defState();
    const s = JSON.parse(raw);
    const clean = sanitizeState(s);
    return clean || defState();
  }catch(e){ return defState(); }
}
let lsWarned = false;
let saverT = null;
function saveState(){
  if(saverT){ clearTimeout(saverT); saverT = null; }
  writeState();
}
// Gộp các lần lưu liên tiếp (vd. bấm đáp án) để đỡ stringify toàn bộ state
function scheduleSave(){
  if(saverT) return;
  saverT = setTimeout(() => { saverT = null; writeState(); }, 200);
}
function writeState(){
  try{
    localStorage.setItem(LS_KEY, JSON.stringify(ST));
    return;
  }catch(e){
    // Nếu đầy bộ nhớ: lược bớt lịch sử cũ rồi thử lại
    if(Array.isArray(ST.attempts) && ST.attempts.length > 3){
      ST.attempts = ST.attempts.slice(0, 3);
      try{
        localStorage.setItem(LS_KEY, JSON.stringify(ST));
        toast("⚠️ Bộ nhớ trình duyệt gần đầy — đã lược bớt lịch sử cũ để lưu tiếp.");
        return;
      }catch(e2){}
    }
    if(!lsWarned){
      lsWarned = true;
      toast("⚠️ Trình duyệt đang chặn lưu trữ cục bộ (localStorage). Tiến độ sẽ không tự lưu — hãy dùng tab Sao lưu & Mở rộng để xuất file sau mỗi lượt.");
    }
  }
}

const HB_MAP = {};
HANDBOOK.forEach(h => HB_MAP[h.id] = h);

const CORE_QS = BASE_QUESTIONS.concat(EXT_QUESTIONS);
const CORE_IDS = new Set(CORE_QS.map(q => q[0]));

let ST = loadState();
let ALL_QS = [];
let Q_MAP = {};

// Kiểm tra "hình dạng" một câu hỏi mở rộng (dùng cho dữ liệu đã lưu & gói mới)
function isShapeValidExtra(q){
  if(!Array.isArray(q) || q.length < 8) return false;
  const id = q[0], b = Number(q[1]), l = Number(q[2]);
  const opts = q[5], ans = Number(q[6]);
  return typeof id === "string" && id.trim() !== "" &&
    [1, 2, 3].includes(b) && [0, 1, 2].includes(l) &&
    typeof q[3] === "string" && typeof q[4] === "string" && q[4].trim() !== "" &&
    Array.isArray(opts) && opts.length === 4 && opts.every(o => typeof o === "string" && o.trim() !== "") &&
    Number.isInteger(ans) && ans >= 0 && ans <= 3;
}
function isValidExtra(q){
  return isShapeValidExtra(q) && !CORE_IDS.has(q[0]) && !!HB_MAP[q[3]];
}

function sanitizeState(obj){
  if(!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const s = defState();
  let ok = false;

  if(obj.seen && typeof obj.seen === "object" && !Array.isArray(obj.seen)){
    const seen = {};
    Object.keys(obj.seen).forEach(k => { if(typeof obj.seen[k] === "number") seen[k] = obj.seen[k]; });
    s.seen = seen; ok = true;
  }
  if(Array.isArray(obj.wrongPool)){
    s.wrongPool = obj.wrongPool.filter(x => typeof x === "string");
    ok = true;
  }
  if(Array.isArray(obj.attempts)){
    s.attempts = obj.attempts.map(a => {
      if(!a || typeof a !== "object" || !Array.isArray(a.details)) return null;
      const details = a.details.filter(d =>
        d && typeof d === "object" &&
        typeof d.id === "string" && d.id &&
        (d.pick === null || d.pick === undefined || [0, 1, 2, 3].includes(Number(d.pick))) &&
        [0, 1, 2, 3].includes(Number(d.ans)) &&
        [1, 2, 3].includes(Number(d.b)) &&
        [0, 1, 2].includes(Number(d.l)) &&
        typeof d.ref === "string"
      ).map(d => ({
        id: d.id,
        pick: d.pick === null || d.pick === undefined ? null : Number(d.pick),
        ans: Number(d.ans),
        ok: !!d.ok,
        flagged: !!d.flagged,
        sec: Math.max(0, Number(d.sec) || 0),
        changes: Math.max(0, Number(d.changes) || 0),
        b: Number(d.b), l: Number(d.l), ref: d.ref
      }));
      if(!details.length) return null;
      return {
        ts: typeof a.ts === "string" ? a.ts : new Date().toISOString(),
        mode: typeof a.mode === "string" ? a.mode : "Bài làm",
        score: details.filter(d => d.ok).length,
        total: details.length,
        sec: Math.max(0, Number(a.sec) || 0),
        details
      };
    }).filter(Boolean);
    ok = true;
  }
  if(obj.qstats && typeof obj.qstats === "object" && !Array.isArray(obj.qstats)){
    const qs = {};
    Object.keys(obj.qstats).forEach(k => {
      const v = obj.qstats[k];
      if(!v || typeof v !== "object") return;
      const n = Math.max(0, Math.floor(Number(v.n) || 0));
      if(!n) return;
      qs[k] = {
        n,
        ok: Math.min(n, Math.max(0, Math.floor(Number(v.ok) || 0))),
        wrong: Math.max(0, Math.floor(Number(v.wrong) || 0)),
        streak: Math.max(0, Math.floor(Number(v.streak) || 0)),
        lastTs: Number.isFinite(Number(v.lastTs)) ? Number(v.lastTs) : 0,
        due: Number.isFinite(Number(v.due)) ? Number(v.due) : 0
      };
    });
    s.qstats = qs; ok = true;
  }
  if(obj.daily && typeof obj.daily === "object" && !Array.isArray(obj.daily)){
    const dl = {};
    Object.keys(obj.daily).forEach(k => {
      if(!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
      const v = obj.daily[k];
      if(!v || typeof v !== "object") return;
      const qn = Math.max(0, Math.floor(Number(v.q) || 0));
      if(!qn) return;
      dl[k] = { q: qn, ok: Math.min(qn, Math.max(0, Math.floor(Number(v.ok) || 0))) };
    });
    s.daily = dl; ok = true;
  }
  if(obj.mastered && typeof obj.mastered === "object" && !Array.isArray(obj.mastered)){
    const m = {};
    Object.keys(obj.mastered).forEach(k => { if(obj.mastered[k]) m[k] = true; });
    s.mastered = m; ok = true;
  }
  if(Array.isArray(obj.extraQs)){
    s.extraQs = obj.extraQs.filter(isShapeValidExtra).map(q => [
      q[0], Number(q[1]), Number(q[2]), q[3], q[4], q[5].slice(0, 4), Number(q[6]),
      typeof q[7] === "string" ? q[7] : ""
    ]);
    ok = true;
  }
  // Lịch sử chẩn đoán của Gia sư AI (lưu kèm tiến độ để không mất khi đổi máy)
  if(Array.isArray(obj.aiLog)){
    const sArr = (v, n, len) => Array.isArray(v) ? v.map(x => String(x).slice(0, len)).filter(Boolean).slice(0, n) : [];
    s.aiLog = obj.aiLog.filter(d => d && typeof d === "object").map(d => ({
      ts: typeof d.ts === "string" ? d.ts : new Date().toISOString(),
      attTs: typeof d.attTs === "string" ? d.attTs : "",
      model: typeof d.model === "string" ? d.model.slice(0, 120) : "",
      score: Number.isFinite(Number(d.score)) ? Number(d.score) : null,
      total: Number.isFinite(Number(d.total)) ? Number(d.total) : null,
      mode: typeof d.mode === "string" ? d.mode.slice(0, 120) : "",
      summary: typeof d.summary === "string" ? d.summary.slice(0, 1500) : "",
      strengths: sArr(d.strengths, 10, 400),
      weakTopics: Array.isArray(d.weakTopics) ? d.weakTopics.filter(w => w && typeof w === "object" && typeof w.id === "string" && HB_MAP[w.id]).slice(0, 15).map(w => ({ id: w.id, name: String(w.name || HB_MAP[w.id].t).slice(0, 160), why: String(w.why || "").slice(0, 600) })) : [],
      gaps: sArr(d.gaps, 15, 400),
      plan: Array.isArray(d.plan) ? d.plan.filter(p => p && typeof p === "object" && (p.title || p.detail)).slice(0, 10).map(p => ({ title: String(p.title || "").slice(0, 200), detail: String(p.detail || "").slice(0, 600) })) : [],
      focus: Array.isArray(d.focus) ? d.focus.map(x => String(x)).filter(id => HB_MAP[id]).slice(0, 5) : [],
      qids: Array.isArray(d.qids) ? d.qids.map(x => String(x)).slice(0, 30) : []
    })).filter(d => d.summary || d.weakTopics.length || d.gaps.length || d.plan.length).slice(0, 25);
    ok = true;
  }
  if(obj.draft && typeof obj.draft === "object" && Array.isArray(obj.draft.items) && obj.draft.items.length){
    const items = obj.draft.items.filter(it =>
      it && typeof it.id === "string" && Array.isArray(it.order) && it.order.length === 4 &&
      (it.pick === null || it.pick === undefined || [0, 1, 2, 3].includes(Number(it.pick)))
    ).map(it => ({
      id: it.id,
      order: it.order.map(Number),
      pick: it.pick === null || it.pick === undefined ? null : Number(it.pick),
      flagged: !!it.flagged,
      sec: Number(it.sec) || 0,
      changes: Number(it.changes) || 0
    }));
    const validItems = items.filter(it => it.order.every(n => [0, 1, 2, 3].includes(n)) && new Set(it.order).size === 4);
    if(validItems.length){
      s.draft = {
        modeLabel: typeof obj.draft.modeLabel === "string" ? obj.draft.modeLabel : "Bài đang làm",
        hideBadges: !!obj.draft.hideBadges,
        useTimer: !!obj.draft.useTimer,
        instant: !!obj.draft.instant,
        remSec: Number.isFinite(Number(obj.draft.remSec)) ? Number(obj.draft.remSec) : 0,
        startedAt: Number.isFinite(Number(obj.draft.startedAt)) ? Number(obj.draft.startedAt) : Date.now(),
        idx: Math.min(Math.max(0, Number(obj.draft.idx) || 0), validItems.length - 1),
        items: validItems
      };
    }
  }
  return ok ? s : null;
}

// Nếu bản cũ có gói câu mở rộng trùng ID với kho gốc mới (Q01–Q200),
// tự động chuyển các câu đó sang ID Q201+ để không mất dữ liệu.
function migrateLegacyExtras(){
  if(!Array.isArray(ST.extraQs) || !ST.extraQs.length) return;
  const used = new Set(CORE_IDS);
  ST.extraQs.forEach(q => { if(Array.isArray(q) && typeof q[0] === "string") used.add(q[0]); });
  let next = 201;
  while(used.has("Q" + next)) next++;
  const remap = {};
  ST.extraQs.forEach(q => {
    if(Array.isArray(q) && typeof q[0] === "string" && CORE_IDS.has(q[0])){
      let nid;
      do { nid = "Q" + next; next++; } while(used.has(nid));
      used.add(nid);
      remap[q[0]] = nid;
      q[0] = nid;
    }
  });
  if(!Object.keys(remap).length) return;
  const fixId = id => remap[id] || id;
  const newSeen = {};
  Object.keys(ST.seen).forEach(id => { newSeen[fixId(id)] = ST.seen[id]; });
  ST.seen = newSeen;
  ST.wrongPool = Array.from(new Set(ST.wrongPool.map(fixId)));
  if(ST.qstats && typeof ST.qstats === "object"){
    const nq = {};
    Object.keys(ST.qstats).forEach(id => { nq[fixId(id)] = ST.qstats[id]; });
    ST.qstats = nq;
  }
  ST.attempts.forEach(a => {
    if(a && Array.isArray(a.details)) a.details.forEach(d => { if(d && d.id) d.id = fixId(d.id); });
  });
  if(ST.draft && Array.isArray(ST.draft.items)){
    ST.draft.items.forEach(it => { if(it && it.id) it.id = fixId(it.id); });
  }
  saveState();
}

function rebuildBank(){
  const map = new Map();
  CORE_QS.forEach(q => map.set(q[0], q));
  (ST.extraQs || []).forEach(q => {
    if(isShapeValidExtra(q) && !CORE_IDS.has(q[0])) map.set(q[0], q);
  });
  ALL_QS = Array.from(map.values());
  Q_MAP = {};
  ALL_QS.forEach(q => Q_MAP[q[0]] = q);
}
migrateLegacyExtras();
rebuildBank();

// ==================== 2. ĐIỀU HƯỚNG TAB & CROSS-LINK ====================
let curTab = "tQuiz";
let retTarget = null; // { attemptIdx, qId }

function switchTab(t){
  curTab = t;
  ["tQuiz", "tBook", "tHist", "tBack", "tAI"].forEach(id => { if($(id)) $(id).classList.toggle("hidden", id !== t); });
  document.querySelectorAll("#navTabs .tab").forEach(b => {
    const on = b.dataset.t === t;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on ? "true" : "false");
  });
  // Chỉ hiện thanh "Quay lại câu" khi đang ở Sổ tay và có câu cần quay lại.
  $("retBar").classList.toggle("hidden", !(t === "tBook" && !!retTarget));
  if(t === "tQuiz") renderSetup();
  if(t === "tBook") renderHandbook();
  if(t === "tHist") renderHistory();
  if(t === "tBack") renderBackup();
  if(t === "tAI" && typeof aiRenderTab === "function") aiRenderTab();
  syncQuizTimer();
}
document.querySelectorAll("#navTabs .tab").forEach(b => b.onclick = () => switchTab(b.dataset.t));
$("brandBtn").onclick = () => { showQuizSub("vSetup"); switchTab("tQuiz"); };

function showQuizSub(v){
  ["vSetup", "vQuiz", "vRev"].forEach(id => $(id).classList.toggle("hidden", id !== v));
  syncQuizTimer();
}

function jumpToHandbook(refId, attemptIdx, qId){
  retTarget = { attemptIdx, qId };
  // Xóa bộ lọc nếu thẻ đang bị ẩn
  hbFilter = "ALL";
  $("hbSrch").value = "";
  document.querySelectorAll("#hbFlt button").forEach(b => b.classList.toggle("bp", b.dataset.hf === "ALL"));
  switchTab("tBook");
  $("retTxt").textContent = "← Quay lại câu [" + qId + "]";
  $("retBar").classList.remove("hidden");
  setTimeout(() => {
    const card = document.getElementById("hb_" + refId);
    if(card){
      card.scrollIntoView({behavior: "smooth", block: "center"});
      card.classList.remove("flash");
      void card.offsetWidth;
      card.classList.add("flash");
    }
  }, 60);
}
$("retBtn").onclick = () => {
  if(!retTarget) return;
  const { attemptIdx, qId } = retTarget;
  retTarget = null;
  $("retBar").classList.add("hidden");
  switchTab("tQuiz");
  // Quay lại từ chế độ luyện tập (không có attemptIdx) → về đúng câu đang làm
  if(attemptIdx === null || attemptIdx === undefined){
    if(quiz && ST.draft && quiz.items.some(it => it.id === qId)){
      flushTime();
      const i = quiz.items.findIndex(it => it.id === qId);
      if(i >= 0) quiz.idx = i;
      showQuizSub("vQuiz");
      renderQuestion();
      syncQuizTimer();
    } else { showQuizSub("vSetup"); renderSetup(); }
    return;
  }
  openReview(attemptIdx);
  setTimeout(() => {
    const el = document.getElementById("rev_" + qId);
    if(el){
      el.scrollIntoView({behavior: "smooth", block: "center"});
      el.classList.remove("flash");
      void el.offsetWidth;
      el.classList.add("flash");
    }
  }, 60);
};

// ==================== 3. TAB 1: THIẾT LẬP & LÀM BÀI ====================
let quiz = null;
let qTimer = null;
let qEnterTs = 0;

function quizInView(){
  return curTab === "tQuiz" && !$("vQuiz").classList.contains("hidden") && !!quiz && !document.hidden && $("mbg").classList.contains("hidden");
}
function flushTime(){
  if(!quiz || !qEnterTs) return;
  const dt = Math.max(0, Math.round((Date.now() - qEnterTs) / 1000));
  if(quiz.items[quiz.idx]) quiz.items[quiz.idx].sec += dt;
  qEnterTs = 0;
}
let tickSaveCnt = 0;
function tick(){
  if(!quiz) return;
  if(quiz.useTimer){
    $("tmrBox").textContent = fmtTime(quiz.remSec);
    $("tmrBox").classList.toggle("dng", quiz.remSec <= 180);
    if(quiz.remSec <= 0){
      stopClock();
      toast("⏰ Hết giờ! Hệ thống tự động nộp bài.");
      submitQuiz();
      return;
    }
    quiz.remSec--;
  }
  // Lưu draft định kỳ ~5 giây/lần để không mất thời gian & đồng hồ khi đóng tab
  if(++tickSaveCnt % 5 === 0 && ST.draft) writeState();
}
function startClock(){
  if(qTimer || !quizInView()) return;
  qEnterTs = Date.now();
  tick();
  qTimer = setInterval(tick, 1000);
}
function stopClock(){
  if(qTimer){ clearInterval(qTimer); qTimer = null; }
  flushTime();
}
function syncQuizTimer(){
  if(quizInView()) startClock();
  else stopClock();
}
document.addEventListener("visibilitychange", () => {
  syncQuizTimer();
  // Rời tab: chốt thời gian câu hiện tại + lưu draft ngay
  if(document.hidden && quiz && ST.draft) writeState();
});
window.addEventListener("pagehide", () => {
  if(quiz){ flushTime(); if(ST.draft) writeState(); }
});
window.addEventListener("beforeunload", e => {
  if(curTab === "tQuiz" && quiz && !$("vQuiz").classList.contains("hidden") &&
     quiz.items.some(it => it.pick !== null || it.flagged)){
    e.preventDefault();
    e.returnValue = "";
  }
});

function renderSetup(){
  rebuildBank();
  const tot = ALL_QS.length;
  const seenCnt = Object.keys(ST.seen).filter(id => Q_MAP[id]).length;
  const wrCnt = ST.wrongPool.filter(id => Q_MAP[id]).length;
  $("topSub").textContent = tot + " Câu + Sổ Tay 15 Chuyên Đề · LLCT220514";
  $("kTot").textContent = tot;
  $("kSeen").textContent = seenCnt + "/" + tot;
  $("kWr").textContent = wrCnt;
  $("kAtt").textContent = ST.attempts.length;
  const dueCnt = ALL_QS.filter(q => isDue(q[0])).length;
  if($("kDue")) $("kDue").textContent = dueCnt;
  if($("dueDesc")) $("dueDesc").textContent = dueCnt > 0
    ? "Hiện có " + dueCnt + " câu đến hạn ôn (rút tối đa 30 câu, ưu tiên câu sai nhiều & lâu chưa gặp)."
    : "Chưa có câu nào đến hạn — làm một đề để hệ thống lên lịch ôn tập.";
  $("weakDesc").textContent = wrCnt > 0
    ? "Hiện có " + wrCnt + " câu đang sai trong kho. Sẽ rút tối đa 30 câu, ưu tiên câu sai nhiều lần."
    : "Chưa có câu sai — sẽ rút câu chưa từng gặp.";
  if(ST.draft && ST.draft.items && ST.draft.items.length){
    const ansCnt = ST.draft.items.filter(x => x.pick !== null).length;
    $("resMeta").textContent = (ST.draft.modeLabel || "Bài đang làm") + " · Đã chọn " + ansCnt + "/" + ST.draft.items.length + " câu.";
    $("resBox").classList.remove("hidden");
  } else {
    $("resBox").classList.add("hidden");
  }
}

document.querySelectorAll("#modeList .mode").forEach(m => {
  m.onclick = () => {
    document.querySelectorAll("#modeList .mode").forEach(x => x.classList.remove("active"));
    m.classList.add("active");
    m.querySelector("input[type=radio]").checked = true;
  };
});
// Phản hồi ngay = luyện tập → tắt đồng hồ đếm ngược (nhớ lựa chọn cũ để trả lại)
let tmrPrev = true;
const chkInstEl = $("chkInst");
if(chkInstEl) chkInstEl.onchange = () => {
  if(chkInstEl.checked){
    tmrPrev = $("chkTmr").checked;
    $("chkTmr").checked = false;
    $("chkTmr").disabled = true;
  } else {
    $("chkTmr").disabled = false;
    $("chkTmr").checked = tmrPrev;
  }
};

// Chọn câu ưu tiên: chưa gặp → sai nhiều/chuỗi đúng ngắn/lâu chưa gặp/đến hạn → còn lại
function pickPrioritized(pool, count){
  const now = Date.now();
  const wrSet = new Set(ST.wrongPool);
  const scored = pool.map(q => {
    const id = q[0];
    const st = ST.qstats[id];
    const seen = ST.seen[id] || 0;
    let score;
    if(!seen){
      score = 100 + Math.random() * 10;
    } else if(!st){
      // Dữ liệu cũ chưa có qstats → dựa vào wrongPool
      score = (wrSet.has(id) ? 70 : 20) + Math.random() * 8;
    } else {
      const daysSince = st.lastTs ? (now - st.lastTs) / 86400000 : 30;
      score = st.wrong * 6 - Math.min(st.streak, 4) * 8 + Math.min(daysSince, 30) * 1.5 + Math.random() * 8;
      if(isDue(id, now)) score += 25;
      if(wrSet.has(id)) score += 15;
    }
    return { q, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, count).map(x => x.q);
}

function buildQuizItems(qList){
  return shuffle(qList).map(q => {
    const order = shuffle([0, 1, 2, 3]);
    return { id: q[0], order, pick: null, flagged: false, sec: 0, changes: 0 };
  });
}

function startQuiz(mode, customList, customLabel){
  // Chặn ghi đè bài làm dở mà không hỏi
  if(ST.draft && ST.draft.items && ST.draft.items.length){
    showModal("Đang có bài làm dở",
      "Bạn có một bài làm dở chưa nộp. Nếu bắt đầu bài mới, bài cũ sẽ bị hủy. Bạn muốn làm gì?",
      [
        {text: "Làm tiếp bài cũ", cls: "bn", fn: () => { quiz = ST.draft; openActiveQuiz(); }},
        {text: "Bắt đầu bài mới", cls: "bp", fn: () => { ST.draft = null; quiz = null; saveState(); startQuiz(mode, customList, customLabel); }}
      ]);
    return;
  }

  let selected = [];
  let label = customLabel || "";
  if(customList){
    selected = customList;
  } else if(mode === "mix30"){
    label = "Đề trộn chuẩn 30 câu";
    const k1 = pickPrioritized(ALL_QS.filter(q => q[1] === 1), 10);
    const k2 = pickPrioritized(ALL_QS.filter(q => q[1] === 2), 10);
    const k3 = pickPrioritized(ALL_QS.filter(q => q[1] === 3), 10);
    selected = k1.concat(k2, k3);
  } else if(mode === "block"){
    const b = Number($("selBlk").value);
    const raw = Number($("selCnt").value);
    const pool = ALL_QS.filter(q => q[1] === b);
    const c = raw > 0 ? Math.min(raw, pool.length) : pool.length;
    label = BLK_NAME[b] + (raw > 0 ? " (" + c + " câu)" : " (toàn khối " + pool.length + " câu)");
    selected = pickPrioritized(pool, c);
  } else if(mode === "weak"){
    label = "Vá lỗ hổng";
    const wr = ALL_QS.filter(q => ST.wrongPool.includes(q[0]));
    selected = wr.length ? pickPrioritized(wr, 30) : pickPrioritized(ALL_QS, 30);
  } else if(mode === "due"){
    label = "Ôn tập đến hạn";
    const now = Date.now();
    selected = pickPrioritized(ALL_QS.filter(q => isDue(q[0], now)), 30);
    if(!selected.length){
      toast("⏰ Chưa có câu nào đến hạn ôn — hãy làm một đề trước để hệ thống lên lịch nhé!");
      return;
    }
  }
  if(!selected.length){ toast("Không có câu hỏi phù hợp!"); return; }

  const instant = !!$("chkInst").checked;
  const useTmr = instant ? false : $("chkTmr").checked;
  if(instant) label = "🎯 Luyện tập: " + (label || "Tự chọn");
  quiz = {
    modeLabel: label,
    hideBadges: instant ? false : $("chkHide").checked,
    useTimer: useTmr,
    instant: instant,
    remSec: useTmr ? Math.min(1800, selected.length * 60) : 0,
    startedAt: Date.now(),
    idx: 0,
    items: buildQuizItems(selected)
  };
  ST.draft = quiz;
  saveState();
  openActiveQuiz();
}

$("startBtn").onclick = () => {
  const m = document.querySelector('input[name="qm"]:checked').value;
  startQuiz(m);
};
$("contRes").onclick = () => { if(ST.draft){ quiz = ST.draft; openActiveQuiz(); } };
$("dropRes").onclick = () => { ST.draft = null; quiz = null; saveState(); renderSetup(); toast("Đã hủy bài làm dở."); };

function openActiveQuiz(){
  // Phòng khi gói câu mở rộng đã bị xóa khỏi kho
  const validItems = quiz.items.filter(it => Q_MAP[it.id]);
  if(!validItems.length){
    quiz = null; ST.draft = null; saveState();
    toast("Bài làm dở không còn câu hỏi hợp lệ trong kho.");
    showQuizSub("vSetup"); renderSetup(); return;
  }
  if(validItems.length !== quiz.items.length){
    quiz.items = validItems;
    quiz.idx = Math.min(quiz.idx || 0, validItems.length - 1);
    ST.draft = quiz; saveState();
  }
  switchTab("tQuiz");
  showQuizSub("vQuiz");
  $("qMode").textContent = quiz.modeLabel;
  $("tmrBox").classList.toggle("hidden", !quiz.useTimer);
  if(quiz.useTimer) $("tmrBox").textContent = fmtTime(quiz.remSec);
  renderQuestion();
  syncQuizTimer();
}

function renderQuestion(){
  const it = quiz.items[quiz.idx];
  const q = Q_MAP[it.id];
  if(!q){ toast("Câu hỏi không còn trong kho (có thể do đặt lại gói câu)."); return; }
  const tot = quiz.items.length;
  const done = quiz.items.filter(x => x.pick !== null).length;
  const flg = quiz.items.filter(x => x.flagged).length;

  $("qStep").textContent = "Câu " + (quiz.idx + 1) + " / " + tot;
  $("qDone").textContent = "Đã chọn: " + done + "/" + tot;
  $("pFill").style.width = Math.round((done / tot) * 100) + "%";
  $("qNum").textContent = "Câu " + (quiz.idx + 1) + " (" + q[0] + ")";
  $("qBlk").textContent = BLK_NAME[q[1]];
  $("qLvl").textContent = LVL_NAME[q[2]];
  $("qBlk").classList.toggle("hidden", quiz.hideBadges);
  $("qLvl").classList.toggle("hidden", quiz.hideBadges);
  $("qStem").textContent = q[4];

  const fTxt = it.flagged ? "🚩 Đã gắn cờ" : "🚩 Gắn cờ";
  $("flgTop").textContent = fTxt;
  $("flgCard").textContent = it.flagged ? "🚩 Đã gắn cờ" : "🚩 Gắn cờ xem lại";
  $("flgTop").classList.toggle("ba", it.flagged);
  $("flgCard").classList.toggle("ba", it.flagged);
  $("flgTop").setAttribute("aria-pressed", it.flagged ? "true" : "false");
  $("flgCard").setAttribute("aria-pressed", it.flagged ? "true" : "false");
  $("flgCnt").textContent = flg + " 🚩";
  $("flgCnt").classList.toggle("hidden", flg === 0);

  const opts = $("qOpts"); opts.innerHTML = "";
  const locked = !!quiz.instant && it.pick !== null;
  it.order.forEach((origIdx, dispIdx) => {
    const b = document.createElement("button");
    b.type = "button";
    let cls = "opt";
    if(it.pick === origIdx) cls += " sel";
    if(locked){
      if(origIdx === q[6]) cls += " ok";
      else if(it.pick === origIdx) cls += " no";
      b.disabled = true;
    }
    b.className = cls;
    b.setAttribute("aria-pressed", it.pick === origIdx ? "true" : "false");
    b.innerHTML = '<span class="ol">' + LETTERS[dispIdx] + '</span><span>' + esc(q[5][origIdx]) + '</span>';
    b.onclick = () => selectOpt(origIdx);
    opts.appendChild(b);
  });

  // Phản hồi ngay ở chế độ luyện tập (hiện đáp án + giải thích + link Sổ tay)
  const fb = $("qFb");
  if(fb){
    if(quiz.instant && it.pick !== null){
      const okPick = it.pick === q[6];
      fb.className = "fb " + (okPick ? "ok" : "no");
      fb.innerHTML = '<div class="fb-t">' + (okPick ? "✓ Chính xác!" : "✗ Chưa đúng — đáp án đúng: " + esc(q[5][q[6]])) + '</div>'
        + '<div style="margin-top:4px"><strong>Giải thích:</strong> ' + esc(q[7]) + '</div>'
        + (HB_MAP[q[3]] ? '<button type="button" class="btn bsm bn" id="qFbHb">📖 ' + esc(HB_MAP[q[3]].t) + '</button>' : '');
      fb.classList.remove("hidden");
      const hbBtn = $("qFbHb");
      if(hbBtn) hbBtn.onclick = () => jumpToHandbook(q[3], null, q[0]);
    } else {
      fb.className = "fb hidden";
      fb.innerHTML = "";
    }
  }

  $("prevBtn").disabled = quiz.idx === 0;
  $("nextBtn").textContent = quiz.idx === tot - 1 ? "Xem lại / Nộp bài" : "Câu tiếp →";

  const grid = $("numGrid"); grid.innerHTML = "";
  quiz.items.forEach((x, i) => {
    const nb = document.createElement("button");
    nb.className = "nbtn" + (x.pick !== null ? " ans" : "") + (x.flagged ? " flg" : "") + (i === quiz.idx ? " cur" : "");
    nb.textContent = i + 1;
    nb.onclick = () => goIdx(i);
    grid.appendChild(nb);
  });
}

function selectOpt(origIdx){
  const it = quiz.items[quiz.idx];
  if(!it) return;
  if(quiz.instant && it.pick !== null) return; // luyện tập: đã trả lời thì khóa đáp án
  if(it.pick !== null && it.pick !== origIdx) it.changes++;
  it.pick = origIdx;
  ST.draft = quiz; scheduleSave();
  renderQuestion();
}
function toggleFlag(){
  const it = quiz.items[quiz.idx];
  it.flagged = !it.flagged;
  ST.draft = quiz; scheduleSave();
  renderQuestion();
}
function goIdx(i){
  flushTime();
  quiz.idx = Math.max(0, Math.min(quiz.items.length - 1, i));
  if(quizInView()) qEnterTs = Date.now();
  ST.draft = quiz; scheduleSave();
  renderQuestion();
}

$("prevBtn").onclick = () => { if(quiz.idx > 0) goIdx(quiz.idx - 1); };
$("nextBtn").onclick = () => {
  if(quiz.idx < quiz.items.length - 1) goIdx(quiz.idx + 1);
  else askSubmit();
};
$("flgTop").onclick = toggleFlag;
$("flgCard").onclick = toggleFlag;
$("subTop").onclick = askSubmit;
$("subSide").onclick = askSubmit;

function askSubmit(){
  if(!quiz) return;
  flushTime();
  const blanks = [];
  quiz.items.forEach((x, i) => { if(x.pick === null) blanks.push(i + 1); });
  const msg = blanks.length
    ? "Bạn còn <strong>" + blanks.length + " câu bỏ trống</strong> (Câu: " + blanks.join(", ") + "). Bạn vẫn muốn nộp bài chứ?"
    : "Bạn đã chọn đủ <strong>" + quiz.items.length + "/" + quiz.items.length + "</strong> câu. Xác nhận nộp bài?";
  showModal("Xác nhận nộp bài", msg, [
    {text: "Làm tiếp"},
    {text: "Nộp bài ngay", cls: "bp", fn: submitQuiz}
  ]);
}

function submitQuiz(){
  if(!quiz) return;
  stopClock();
  // Lọc bỏ câu không còn trong kho (vd. vừa đổi gói câu / nhập tiến độ khác)
  const live = quiz.items.filter(it => Q_MAP[it.id]);
  if(!live.length){
    quiz = null; ST.draft = null; saveState();
    toast("Bài làm không còn câu hỏi hợp lệ trong kho.");
    showQuizSub("vSetup"); renderSetup();
    return;
  }
  const totalSec = live.reduce((s, x) => s + x.sec, 0) || Math.round((Date.now() - quiz.startedAt) / 1000);
  let correct = 0;
  const wrSet = new Set(ST.wrongPool);
  const now = Date.now();
  const details = live.map(it => {
    const q = Q_MAP[it.id];
    const ok = it.pick === q[6];
    if(ok){ correct++; wrSet.delete(it.id); } else { wrSet.add(it.id); }
    ST.seen[it.id] = (ST.seen[it.id] || 0) + 1;
    // Thống kê từng câu + lên lịch ôn tập (spaced repetition nhẹ)
    const st = ST.qstats[it.id] || { n: 0, ok: 0, wrong: 0, streak: 0, lastTs: 0, due: 0 };
    st.n++;
    if(ok){ st.ok++; st.streak++; } else { st.wrong++; st.streak = 0; }
    st.lastTs = now;
    st.due = now + SR_STEPS[Math.min(st.streak, SR_STEPS.length - 1)];
    ST.qstats[it.id] = st;
    return {
      id: it.id, pick: it.pick, ans: q[6], ok,
      flagged: it.flagged, sec: it.sec, changes: it.changes,
      b: q[1], l: q[2], ref: q[3]
    };
  });
  ST.wrongPool = Array.from(wrSet);
  // Thống kê theo ngày (tính chuỗi ngày học)
  const tk = todayKey();
  const dl = ST.daily[tk] || { q: 0, ok: 0 };
  dl.q += details.length; dl.ok += correct;
  ST.daily[tk] = dl;
  const att = {
    ts: new Date(now).toISOString(),
    mode: quiz.modeLabel,
    score: correct,
    total: details.length,
    sec: totalSec,
    details
  };
  ST.attempts.unshift(att);
  if(ST.attempts.length > 30) ST.attempts = ST.attempts.slice(0, 30);
  ST.draft = null;
  quiz = null;
  saveState();
  openReview(0);
  if(typeof aiAfterSubmit === "function") aiAfterSubmit(0);
}

function showShortcuts(){
  showModal("⌨️ Phím tắt",
    '<ul style="margin:0;padding-left:18px;line-height:1.9;font-size:13.5px">'
    + '<li><strong>A–D</strong> hoặc <strong>1–4</strong>: chọn đáp án</li>'
    + '<li><strong>←</strong> / <strong>→</strong>: câu trước / câu tiếp</li>'
    + '<li><strong>F</strong>: gắn / bỏ cờ 🚩</li>'
    + '<li><strong>?</strong>: mở bảng phím tắt này</li>'
    + '<li><strong>Esc</strong>: đóng hộp thoại</li>'
    + '</ul>',
    [{text: "Đóng", cls: "bp"}]);
}
const kbdHelpBtn = $("kbdHelp");
if(kbdHelpBtn) kbdHelpBtn.onclick = showShortcuts;

// Phím tắt toàn trang (bỏ qua khi đang gõ trong ô nhập)
document.addEventListener("keydown", e => {
  if(e.key === "Escape"){ if(closeModalByEsc()) e.preventDefault(); return; }
  const tg = (e.target && e.target.tagName ? e.target.tagName : "").toLowerCase();
  if(tg === "input" || tg === "textarea" || tg === "select" || (e.target && e.target.isContentEditable)) return;
  if(e.ctrlKey || e.metaKey || e.altKey) return;
  if($("mbg").classList.contains("hidden") && (e.key === "?" || (e.key === "/" && e.shiftKey))){
    e.preventDefault();
    showShortcuts();
    return;
  }
  if(curTab !== "tQuiz" || $("vQuiz").classList.contains("hidden") || !$("mbg").classList.contains("hidden") || !quiz) return;
  const k = e.key.toLowerCase();
  if(k === "arrowleft" && quiz.idx > 0) goIdx(quiz.idx - 1);
  else if(k === "arrowright" && quiz.idx < quiz.items.length - 1) goIdx(quiz.idx + 1);
  else if(k === "f"){ e.preventDefault(); toggleFlag(); }
  else {
    const idxMap = {a: 0, b: 1, c: 2, d: 3, "1": 0, "2": 1, "3": 2, "4": 3};
    if(k in idxMap){
      const orig = quiz.items[quiz.idx].order[idxMap[k]];
      if(orig !== undefined) selectOpt(orig);
    }
  }
});

// ==================== 4. XEM LẠI & MÃ LOG V4 ====================
let curRevIdx = 0;
let curRevFlt = "all";

function makeBars(el, rows){
  el.innerHTML = rows.map(r => {
    const pct = r.tot ? Math.round((r.ok / r.tot) * 100) : 0;
    const col = pct >= 85 ? "var(--g)" : pct >= 60 ? "var(--a)" : "var(--r)";
    return '<div class="bet" style="font-size:13px;font-weight:600"><span>' + esc(r.lbl) + '</span><span>' + r.ok + '/' + r.tot + ' (' + pct + '%)</span></div>'
      + '<div class="bar-t"><div class="bar-f" style="width:' + pct + '%;background:' + col + '"></div></div>';
  }).join("");
}

function buildLogV4(att, attIdx){
  const lan = ST.attempts.length - attIdx;
  const pct = Math.round((att.score / att.total) * 100);
  const kStat = [1, 2, 3].map(b => {
    const arr = att.details.filter(d => d.b === b);
    return "K" + b + "=" + arr.filter(d => d.ok).length + "/" + arr.length;
  }).join(" ");
  const lStat = [0, 1, 2].map(l => {
    const arr = att.details.filter(d => d.l === l);
    return ["NHO", "HIEU", "VD"][l] + "=" + arr.filter(d => d.ok).length + "/" + arr.length;
  }).join(" ");
  const wrongs = att.details.filter(d => !d.ok).map(d => d.id + "(" + d.ref + ":" + (d.pick === null ? "BO_TRONG" : "SAI") + "," + d.sec + "s)").join(", ") || "KHONG";
  const flgOk = att.details.filter(d => d.ok && d.flagged).map(d => d.id).join(", ") || "KHONG";
  const chg = att.details.filter(d => d.changes > 0).map(d => d.id + "(" + (d.ok ? "DUNG" : "SAI") + "x" + d.changes + ")").join(", ") || "KHONG";
  const fast = att.details.filter(d => !d.ok && d.sec <= 5).map(d => d.id + "(" + d.sec + "s)").join(", ") || "KHONG";
  const slow = att.details.slice().sort((a, b) => b.sec - a.sec).slice(0, 5).map(d => d.id + "(" + d.sec + "s)").join(", ");
  const seenCnt = Object.keys(ST.seen).filter(id => Q_MAP[id]).length;
  return [
    "[LSD_LOG_V4]",
    "TIME: " + att.ts,
    "MODE: " + att.mode,
    "LAN: #" + lan,
    "DIEM: " + att.score + "/" + att.total + " (" + pct + "%)",
    "TG: " + fmtTime(att.sec),
    "BANK_SEEN: " + seenCnt + "/" + ALL_QS.length,
    "WRONG_POOL: " + (ST.wrongPool.join(",") || "TRONG"),
    "KHOI: " + kStat,
    "MUCDO: " + lStat,
    "SAI_VA_BO_TRONG: " + wrongs,
    "GAN_CO_NHUNG_DUNG: " + flgOk,
    "DOI_DAP_AN: " + chg,
    "BAM_VOI: " + fast,
    "CHAM_NHAT: " + slow,
    "[/LSD_LOG_V4]"
  ].join("\n");
}

function openReview(attIdx){
  curRevIdx = attIdx;
  curRevFlt = "all";
  const att = ST.attempts[attIdx];
  if(!att) return;
  showQuizSub("vRev");
  const pct = Math.round((att.score / att.total) * 100);
  $("rGoal").textContent = pct >= 90 ? "🏆 Đạt mục tiêu phòng thi (≥90%)" : pct >= 70 ? "📈 Khá — Cần vá thêm lỗ hổng" : "⚠️ Cần ôn lại Sổ tay";
  $("rGoal").className = "pill " + (pct >= 90 ? "pg" : pct >= 70 ? "pa" : "pr");
  $("rScore").textContent = att.score;
  $("rTotal").textContent = "/ " + att.total;
  $("rPct").textContent = "(" + pct + "%)";
  $("rMeta").textContent = att.mode + " · Thời gian: " + fmtTime(att.sec) + " · " + new Date(att.ts).toLocaleString("vi-VN");

  makeBars($("rBlkB"), [1, 2, 3].map(b => {
    const a = att.details.filter(d => d.b === b);
    return {lbl: BLK_NAME[b], ok: a.filter(d => d.ok).length, tot: a.length};
  }));
  makeBars($("rLvlB"), [0, 1, 2].map(l => {
    const a = att.details.filter(d => d.l === l);
    return {lbl: LVL_NAME[l], ok: a.filter(d => d.ok).length, tot: a.length};
  }));

  $("logBox").value = buildLogV4(att, attIdx);
  const wrongIds = att.details.filter(d => !d.ok).map(d => d.id);
  $("rRetry").classList.toggle("hidden", wrongIds.length === 0);
  $("rRetry").onclick = () => startQuiz("custom", wrongIds.map(id => Q_MAP[id]).filter(Boolean), "Làm lại " + wrongIds.length + " câu sai");

  document.querySelectorAll("#revFlt button").forEach(b => b.classList.toggle("bp", b.dataset.rf === "all"));
  renderRevList();
  if(typeof aiRenderReview === "function") aiRenderReview(attIdx);
}

function renderRevList(){
  const att = ST.attempts[curRevIdx];
  const box = $("revList"); box.innerHTML = "";
  if(!att) return;
  const list = att.details.filter(d => {
    if(curRevFlt === "wrong") return !d.ok;
    if(curRevFlt === "flagged") return d.flagged;
    return true;
  });
  if(!list.length){ box.innerHTML = '<div style="color:var(--mut);font-size:13.5px">Không có câu nào trong bộ lọc này.</div>'; return; }

  let shown = 0;
  list.forEach(d => {
    const q = Q_MAP[d.id];
    if(!q) return;
    shown++;
    const hb = HB_MAP[d.ref];
    const div = document.createElement("div");
    div.className = "rev " + (d.ok ? "ok" : "no");
    div.id = "rev_" + d.id;
    div.innerHTML =
      '<div class="bet">'
        + '<div class="row">'
          + '<span class="pill ' + (d.ok ? 'pg' : 'pr') + '">' + (d.ok ? '✓ Đúng' : '✗ ' + (d.pick === null ? 'Bỏ trống' : 'Sai')) + '</span>'
          + '<span class="pill pp">' + esc(d.id) + '</span>'
          + '<span class="pill pn">' + BLK_NAME[d.b] + '</span>'
          + '<span class="pill pa">' + LVL_NAME[d.l] + '</span>'
          + (d.flagged ? '<span class="pill pa">🚩</span>' : '')
          + '<span class="pill">' + d.sec + 's</span>'
        + '</div>'
        + (hb ? '<button type="button" class="btn bsm bn" data-jump="' + escA(d.ref) + '" data-qid="' + escA(d.id) + '">📖 Xem kiến thức: ' + esc(hb.t) + '</button>' : '')
      + '</div>'
      + '<div style="font-weight:700;margin-top:8px">' + shown + '. ' + esc(q[4]) + '</div>'
      + (d.pick !== null && q[5][d.pick] !== undefined ? '<div class="ab ' + (d.ok ? 'ok' : 'no') + '"><strong>Bạn chọn:</strong> ' + esc(q[5][d.pick]) + '</div>' : '<div class="ab no"><strong>Bạn chọn:</strong> (Bỏ trống)</div>')
      + (!d.ok ? '<div class="ab ok"><strong>Đáp án đúng:</strong> ' + esc(q[5][d.ans] !== undefined ? q[5][d.ans] : "(không rõ)") + '</div>' : '')
      + '<div class="ab"><strong>Giải thích:</strong> ' + esc(q[7]) + '</div>';
    box.appendChild(div);
  });
  if(!shown){ box.innerHTML = '<div style="color:var(--mut);font-size:13.5px">Không tìm thấy câu hỏi tương ứng trong kho hiện tại.</div>'; }

  box.querySelectorAll("[data-jump]").forEach(b => {
    b.onclick = () => jumpToHandbook(b.dataset.jump, curRevIdx, b.dataset.qid);
  });
}

document.querySelectorAll("#revFlt button").forEach(b => {
  b.onclick = () => {
    curRevFlt = b.dataset.rf;
    document.querySelectorAll("#revFlt button").forEach(x => x.classList.toggle("bp", x === b));
    renderRevList();
  };
});
$("copyLog").onclick = () => copyText($("logBox").value);
$("rNew").onclick = () => startQuiz("mix30");
$("rHome").onclick = () => { showQuizSub("vSetup"); renderSetup(); };

// ==================== 5. TAB 2: SỔ TAY TỔNG HỢP ====================
let hbFilter = "ALL";

function renderHandbook(){
  // Tìm không phân biệt dấu; nhiều từ khóa = phải khớp tất cả (AND)
  const kws = norm($("hbSrch").value).split(" ").map(s => s.trim()).filter(Boolean);
  const wrSet = new Set(ST.wrongPool);
  const mastCnt = HANDBOOK.filter(h => ST.mastered[h.id]).length;
  $("hbMast").textContent = "Đã thuộc: " + mastCnt + " / " + HANDBOOK.length;

  const box = $("hbList"); box.innerHTML = "";
  let shown = 0;

  HANDBOOK.forEach(h => {
    const relQs = ALL_QS.filter(q => q[3] === h.id);
    const wrCnt = relQs.filter(q => wrSet.has(q[0])).length;
    const seenCnt = relQs.filter(q => ST.seen[q[0]]).length;
    const okCnt = Math.max(0, seenCnt - wrCnt);

    if(hbFilter === "1" || hbFilter === "2" || hbFilter === "3"){
      if(String(h.b) !== hbFilter) return;
    } else if(hbFilter === "WRONG" && wrCnt === 0) return;

    if(kws.length){
      const hay = norm(h.t + " " + h.pts.join(" ") + " " + h.trap);
      if(!kws.every(w => hay.includes(w))) return;
    }
    shown++;
    const isMast = !!ST.mastered[h.id];
    // Gợi ý đánh dấu "đã thuộc": đã làm đủ nhiều câu và tỉ lệ đúng ≥ 85%
    const relStat = relQs.map(q => ST.qstats[q[0]]).filter(Boolean);
    const totN = relStat.reduce((s, x) => s + x.n, 0);
    const totOk2 = relStat.reduce((s, x) => s + x.ok, 0);
    const eligible = !isMast && relQs.length > 0 && totN >= Math.min(6, relQs.length) && (totOk2 / totN) >= 0.85;
    const div = document.createElement("div");
    div.className = "hb" + (isMast ? " mast" : "") + (wrCnt > 0 ? " hw" : "");
    div.id = "hb_" + h.id;
    div.innerHTML =
      '<div class="bet">'
        + '<div>'
          + '<div class="row" style="margin-bottom:4px">'
            + '<span class="pill pn">' + BLK_NAME[h.b] + '</span>'
            + '<span class="pill ' + (wrCnt > 0 ? 'pr' : 'pg') + '">Đúng ' + okCnt + '/' + relQs.length + ' · Đang sai ' + wrCnt + '</span>'
            + (isMast ? '<span class="pill pg">✓ Đã thuộc</span>' : '')
            + (eligible ? '<span class="pill pg">✨ Đủ điều kiện thuộc</span>' : '')
          + '</div>'
          + '<h3 style="font-size:16px;color:var(--n)">' + esc(h.t) + '</h3>'
        + '</div>'
        + '<div class="row">'
          + '<button class="btn bsm ' + (isMast ? 'bg' : '') + '" data-mast="' + h.id + '">' + (isMast ? '✓ Đã thuộc' : 'Đánh dấu đã thuộc') + '</button>'
          + '<button class="btn bsm bp" data-prac="' + h.id + '">🎯 Luyện nhanh (' + relQs.length + ' câu)</button>'
        + '</div>'
      + '</div>'
      + '<ul>' + h.pts.map(p => '<li>' + esc(p) + '</li>').join("") + '</ul>'
      + '<div class="trap"><strong>💡 Mẹo nhớ &amp; Bẫy dễ nhầm:</strong> ' + esc(h.trap) + '</div>';
    box.appendChild(div);
  });

  if(!shown){
    box.innerHTML = '<div class="card" style="text-align:center;color:var(--mut)">Không tìm thấy chuyên đề nào khớp bộ lọc.</div>';
  }
  box.querySelectorAll("[data-mast]").forEach(b => {
    b.onclick = () => {
      const id = b.dataset.mast;
      ST.mastered[id] = !ST.mastered[id];
      saveState(); renderHandbook();
    };
  });
  box.querySelectorAll("[data-prac]").forEach(b => {
    b.onclick = () => {
      const id = b.dataset.prac;
      const list = ALL_QS.filter(q => q[3] === id);
      startQuiz("custom", list, "Luyện chuyên đề: " + HB_MAP[id].t);
    };
  });
}

$("hbSrch").oninput = renderHandbook;
document.querySelectorAll("#hbFlt button").forEach(b => {
  b.onclick = () => {
    hbFilter = b.dataset.hf;
    document.querySelectorAll("#hbFlt button").forEach(x => x.classList.toggle("bp", x === b));
    renderHandbook();
  };
});

// ==================== 6. TAB 3: LỊCH SỬ & TIẾN ĐỘ ====================
function renderHistory(){
  const tot = ALL_QS.length;
  const seenCnt = Object.keys(ST.seen).filter(id => Q_MAP[id]).length;
  const wrCnt = ST.wrongPool.filter(id => Q_MAP[id]).length;
  const mastCnt = HANDBOOK.filter(h => ST.mastered[h.id]).length;
  const avg = ST.attempts.length
    ? Math.round(ST.attempts.reduce((s, a) => s + (a.score / a.total) * 100, 0) / ST.attempts.length)
    : 0;

  $("hSeen").textContent = seenCnt + "/" + tot;
  $("hWr").textContent = wrCnt;
  $("hAvg").textContent = avg + "%";
  $("hMast").textContent = mastCnt + "/" + HANDBOOK.length;
  const dueNow = ALL_QS.filter(q => isDue(q[0])).length;
  if($("hStreak")) $("hStreak").textContent = studyStreak();
  const td = ST.daily[todayKey()];
  if($("hToday")) $("hToday").textContent = (td && td.q
    ? "Hôm nay: đã làm " + td.q + " câu · đúng " + td.ok + " (" + Math.round(td.ok / td.q * 100) + "%)"
    : "Hôm nay chưa làm câu nào") + " · Đang có " + dueNow + " câu đến hạn ôn.";
  $("hCnt").textContent = ST.attempts.length + " lượt";

  // Tỉ lệ đúng theo từng chuyên đề (s01–s15), tính trên toàn bộ lượt đã làm
  const topicB = $("hTopicB");
  if(topicB){
    const anyData = Object.keys(ST.qstats).length > 0;
    if(anyData){
      const rows = HANDBOOK.map(h => {
        const qs = ALL_QS.filter(q => q[3] === h.id);
        let n = 0, okN = 0;
        qs.forEach(q => { const st = ST.qstats[q[0]]; if(st){ n += st.n; okN += st.ok; } });
        return { lbl: h.id + " · " + h.t, ok: okN, tot: n };
      });
      makeBars(topicB, rows);
    } else {
      topicB.innerHTML = '<div style="color:var(--mut);font-size:13.5px">Chưa có dữ liệu — hãy làm một đề để xem tỉ lệ đúng theo chuyên đề.</div>';
    }
  }

  const box = $("hList"); box.innerHTML = "";
  if(!ST.attempts.length){
    box.innerHTML = '<div style="color:var(--mut);font-size:13.5px">Chưa có lượt làm nào. Hãy sang tab Làm bài để bắt đầu!</div>';
    return;
  }
  ST.attempts.forEach((a, i) => {
    const pct = Math.round((a.score / a.total) * 100);
    const div = document.createElement("div");
    div.className = "hist bet";
    div.innerHTML =
      '<div><strong>Lượt #' + (ST.attempts.length - i) + ' — ' + esc(a.mode) + '</strong>'
      + '<div style="font-size:12px;color:var(--mut)">' + new Date(a.ts).toLocaleString("vi-VN") + ' · Thời gian: ' + fmtTime(a.sec) + '</div></div>'
      + '<div class="row"><span class="pill ' + (pct >= 90 ? 'pg' : pct >= 70 ? 'pa' : 'pr') + '">' + a.score + '/' + a.total + ' (' + pct + '%)</span>'
      + '<button type="button" class="btn bsm">Xem lại →</button></div>';
    // Chỉ nút "Xem lại" bấm được (tránh bấm nhầm cả dòng)
    div.querySelector("button").onclick = () => { switchTab("tQuiz"); openReview(i); };
    box.appendChild(div);
  });
}

// ==================== 7. TAB 4: SAO LƯU & MỞ RỘNG KHO CÂU ====================
function renderBackup(){
  const ext = (ST.extraQs || []).length;
  $("packStat").textContent = "Hiện có: " + ALL_QS.length + " câu (mặc định " + CORE_QS.length + " + mở rộng " + ext + ")";
}

$("expProg").onclick = () => {
  // Kèm __meta để nhận diện file tiến độ; sanitizeState bỏ qua khoá lạ này
  const payload = Object.assign({}, ST, {
    __meta: { app: "lich-su-dang", schema: 2, exportedAt: new Date().toISOString() }
  });
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json"});
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = "lsd_tien_do_" + new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-") + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast("💾 Đã tải xuống file sao lưu tiến độ!");
};

$("impProg").onclick = () => $("fProg").click();
$("fProg").onchange = e => {
  const f = e.target.files[0]; if(!f) return;
  const r = new FileReader();
  r.onload = () => {
    try{
      const obj = JSON.parse(r.result);
      const s = sanitizeState(obj);
      if(!s) throw new Error("invalid");
      const meta = obj && obj.__meta;
      const when = (meta && meta.exportedAt && !isNaN(new Date(meta.exportedAt)))
        ? new Date(meta.exportedAt).toLocaleString("vi-VN") : "không rõ";
      const summary = "File xuất lúc: " + when + " · " + s.attempts.length + " lượt làm · "
        + Object.keys(s.seen).length + " câu đã gặp · " + s.wrongPool.length + " câu đang sai · "
        + (s.extraQs || []).length + " câu mở rộng.";
      showModal("Khôi phục tiến độ?",
        "Tiến độ hiện tại sẽ bị <strong>ghi đè</strong>.<br><span style=\"font-size:12.5px\">" + esc(summary) + "</span>",
        [
          {text: "Hủy"},
          {text: "Ghi đè", cls: "bp", fn: () => {
            ST = s;
            

migrateLegacyExtras();
            rebuildBank();
            saveState();
            if(quiz){ quiz = null; stopClock(); showQuizSub("vSetup"); }
            renderSetup();
            renderBackup();
            if(curTab === "tHist") renderHistory();
            if(curTab === "tBook") renderHandbook();
            toast("✅ Đã khôi phục tiến độ thành công!");
          }}
        ]);
    }catch(err){ toast("❌ File không đúng định dạng tiến độ (.json)."); }
  };
  r.readAsText(f); e.target.value = "";
};

$("impLogBtn").onclick = () => {
  const txt = $("impLogTa").value;
  if(!txt.trim()){ toast("Hãy dán Mã Log vào ô trước."); return; }
  const wrSet = new Set(ST.wrongPool);
  let added = 0;
  // Chấp nhận "Q7", "Q07", "Q 7", "Q201"... → chuẩn hóa về đúng khoá Q_MAP
  const addFromLines = lines => lines.forEach(line => {
    (line.match(/\bQ\s*\d+\b/gi) || []).forEach(tok => {
      const id = "Q" + String(parseInt(tok.replace(/\D/g, ""), 10)).padStart(2, "0");
      if(Q_MAP[id]){ wrSet.add(id); ST.seen[id] = (ST.seen[id] || 0) + 1; added++; }
    });
  });
  addFromLines(txt.match(/WRONG_POOL:\s*([^\n]+)/g) || []);
  addFromLines(txt.match(/SAI_VA_BO_TRONG:\s*([^\n]+)/g) || []);
  ST.wrongPool = Array.from(wrSet);
  saveState();
  renderSetup();
  toast(added ? "✅ Đã nạp " + added + " lượt mã câu sai vào kho!" : "Không tìm thấy mã câu (Q01–Q200 hoặc câu mở rộng) trong chuỗi Log.");
};

function mergeExtraPack(jsonStr){
  try{
    const arr = JSON.parse(jsonStr);
    if(!Array.isArray(arr)) throw new Error("not array");
    let bad = 0, dup = 0;
    const valid = [];
    arr.forEach(q => {
      if(!Array.isArray(q)){ bad++; return; }
      if(CORE_IDS.has(q[0])){ dup++; return; }
      if(!isValidExtra(q)){ bad++; return; }
      valid.push([
        q[0], Number(q[1]), Number(q[2]), q[3], q[4],
        q[5].slice(0, 4), Number(q[6]), typeof q[7] === "string" ? q[7] : ""
      ]);
    });
    if(!valid.length){
      toast("❌ Không có câu hợp lệ (kiểm tra định dạng và ID không trùng Q01–Q200).");
      return;
    }
    const map = new Map((ST.extraQs || []).map(q => [q[0], q]));
    valid.forEach(q => map.set(q[0], q));
    ST.extraQs = Array.from(map.values());
    rebuildBank(); saveState(); renderBackup(); renderSetup();
    let msg = "✅ Đã cộng dồn " + valid.length + " câu! Tổng kho: " + ALL_QS.length + " câu.";
    if(bad || dup) msg += " Bỏ qua " + (bad + dup) + " câu lỗi/trùng ID gốc.";
    toast(msg);
  }catch(err){ toast("❌ Lỗi cú pháp JSON gói câu hỏi."); }
}

$("impPackFile").onclick = () => $("fPack").click();
$("fPack").onchange = e => {
  const f = e.target.files[0]; if(!f) return;
  const r = new FileReader();
  r.onload = () => mergeExtraPack(r.result);
  r.readAsText(f); e.target.value = "";
};
$("impPackText").onclick = () => mergeExtraPack($("packTa").value);

$("showSample").onclick = () => {
  const sample = JSON.stringify([
    ["Q201", 1, 0, "s01", "Nội dung câu hỏi mẫu?", ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"], 1, "Giải thích ngắn gọn 1 câu."]
  ], null, 2);
  showModal("Định dạng mẫu gói câu hỏi (.json)",
    '<pre style="background:#1C1917;color:#F5F0E6;padding:10px;border-radius:8px;overflow:auto;font-size:12px">' + esc(sample) + '</pre>'
    + '<div style="font-size:12.5px">Trong đó: <code>block</code> = 1|2|3, <code>level</code> = 0(Nhớ)|1(Hiểu)|2(VD), <code>refId</code> = s01..s15, <code>ans</code> = 0..3. ID gói mở rộng dùng từ <code>Q201</code> trở lên (Q01–Q200 được bảo vệ).</div>',
    [{text: "Đóng", cls: "bp"}]
  );
};

$("resetPack").onclick = () => {
  showModal("Đặt lại kho câu mặc định?", "Xóa toàn bộ câu hỏi mở rộng và quay về 200 câu mặc định?", [
    {text: "Hủy"},
    {text: "Đặt lại", cls: "br", fn: () => {
      ST.extraQs = [];
      if(ST.draft && ST.draft.items && ST.draft.items.some(it => !CORE_IDS.has(it.id))){
        ST.draft = null; quiz = null; stopClock(); showQuizSub("vSetup");
      }
      rebuildBank(); saveState(); renderBackup(); renderSetup();
      toast("Đã đặt lại 200 câu mặc định.");
    }}
  ]);
};

$("resetBtn").onclick = () => {
  showModal("Xác nhận lần 1/2", "Bạn có chắc muốn xóa toàn bộ lịch sử thi, kho câu sai và trạng thái đã thuộc?", [
    {text: "Hủy"},
    {text: "Tiếp tục", cls: "br", fn: () => {
      showModal("Xác nhận lần 2/2", "Thao tác này không thể hoàn tác. Xác nhận xóa vĩnh viễn?", [
        {text: "Hủy"},
        {text: "Xóa vĩnh viễn", cls: "br", fn: () => {
          const keepExtra = ST.extraQs || [];
          ST = defState(); ST.extraQs = keepExtra;
          quiz = null; retTarget = null; stopClock();
          saveState(); renderSetup(); renderBackup();
          toast("🗑️ Đã xóa toàn bộ tiến độ.");
        }}
      ]);
    }}
  ]);
};

// ==================== CHỦ ĐỀ SÁNG/TỐI ====================
const THEME_KEY = "lsd_theme";
const themeBtn = $("themeBtn");
function applyTheme(t){
  document.documentElement.setAttribute("data-theme", t);
  if(themeBtn){
    themeBtn.textContent = t === "dark" ? "☀️" : "🌙";
    themeBtn.title = t === "dark" ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối";
    themeBtn.setAttribute("aria-label", themeBtn.title);
  }
}
function currentTheme(){
  const t = document.documentElement.getAttribute("data-theme");
  if(t === "dark" || t === "light") return t;
  return (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
}
if(themeBtn) themeBtn.onclick = () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  applyTheme(next);
  try{ localStorage.setItem(THEME_KEY, next); }catch(e){}
  toast(next === "dark" ? "🌙 Đã chuyển sang giao diện Tối" : "☀️ Đã chuyển sang giao diện Sáng");
};
// Nếu người dùng chưa chọn tay thì theo hệ thống máy
if(window.matchMedia){
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const onSys = e => { let saved = null; try{ saved = localStorage.getItem(THEME_KEY); }catch(err){} if(saved === "dark" || saved === "light") return; applyTheme(e.matches ? "dark" : "light"); };
  if(mq.addEventListener) mq.addEventListener("change", onSys); else if(mq.addListener) mq.addListener(onSys);
}
// ==================== 8. KHỞI TẠO ====================
try{ if(window.self !== window.top) $("envBan").classList.remove("hidden"); }catch(e){ $("envBan").classList.remove("hidden"); }
$("closeBan").onclick = () => $("envBan").classList.add("hidden");
applyTheme(currentTheme());
renderSetup();
renderBackup();
