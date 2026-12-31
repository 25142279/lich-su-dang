// ==================== 9. GIA SƯ AI: CHẨN ĐOÁN & TẠO CÂU HỎI ====================
// Gọi API OpenAI-compatible trực tiếp từ trình duyệt (chạy được trên GitHub Pages, không cần server).
// Khóa API chỉ lưu trong localStorage của máy này (key lsd_ai_cfg), KHÔNG nằm trong file tiến độ xuất ra.

const AI_CFG_KEY = "lsd_ai_cfg";
const AI_PRESETS = {
  gemini:     { name: "Google Gemini (khuyên dùng · có CORS)", base: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.0-flash" },
  groq:       { name: "Groq (có CORS · có gói free)", base: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile" },
  openrouter: { name: "OpenRouter (có CORS)", base: "https://openrouter.ai/api/v1", model: "google/gemini-2.0-flash-001" },
  openai:     { name: "OpenAI (có CORS)", base: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  proxy:      { name: "🔧 Proxy Cloudflare Worker (mọi cổng API)", base: "https://ten.workers.dev/v1", model: "deepseek-v4.1-flash-1214-cb" },
  custom:     { name: "Khác (tự nhập — phải có CORS)", base: "", model: "" }
};

const aiBusy = { analyzing: false, generating: false };

function aiLoadCfg(){
  const def = { preset: "gemini", base: AI_PRESETS.gemini.base, model: AI_PRESETS.gemini.model, key: "", auto: false, noKey: false, lean: true };
  try{
    const c = JSON.parse(localStorage.getItem(AI_CFG_KEY) || "null");
    if(c && typeof c === "object"){
      return {
        preset: AI_PRESETS[c.preset] ? c.preset : "custom",
        base: typeof c.base === "string" ? c.base : def.base,
        model: typeof c.model === "string" ? c.model : def.model,
        key: typeof c.key === "string" ? c.key : "",
        auto: !!c.auto,
        noKey: !!c.noKey,
        lean: c.lean === undefined ? true : !!c.lean
      };
    }
  }catch(e){}
  return def;
}
function aiSaveCfg(c){
  try{ localStorage.setItem(AI_CFG_KEY, JSON.stringify(c)); return true; }
  catch(e){ toast("⚠️ Không lưu được cấu hình AI (localStorage bị chặn?)."); return false; }
}
function aiHasKey(){ const c = aiLoadCfg(); return !!(c.base && c.model && (c.key || c.noKey)); }
// ---------- Gọi API ----------
async function aiFetchChat(messages, opts){
  const cfg = aiLoadCfg();
  if(!cfg.key && !cfg.noKey) throw new Error("Chưa nhập API Key — vào tab 🤖 AI Gia sư để cấu hình.");
  if(!cfg.base || !cfg.model) throw new Error("Chưa nhập Base URL hoặc Model trong tab 🤖 AI Gia sư.");
  const url = cfg.base.replace(/\/+$/, "") + "/chat/completions";
  const body = {
    model: cfg.model,
    messages: messages,
    temperature: (opts && opts.temperature != null) ? opts.temperature : 0.25,
    stream: false
  };
  const ac = new AbortController();
  const tid = setTimeout(() => { try{ ac.abort(); }catch(e){} }, (opts && opts.timeout) || 90000);
  let res;
  const headers = { "Content-Type": "application/json" };
  if(cfg.key) headers["Authorization"] = "Bearer " + cfg.key;
  try{
    res = await fetch(url, {
      method: "POST",
      headers: headers,
      body: JSON.stringify(body),
      signal: ac.signal
    });
  }catch(err){
    clearTimeout(tid);
    if(err && err.name === "AbortError") throw new Error("Hết thời gian chờ API (quá 90 giây).");
    throw new Error("Trình duyệt chặn kết nối (CORS) hoặc không tới được máy chủ. "
      + "Nhiều cổng API trung gian không cho phép gọi thẳng từ web — hãy dùng nhà cung cấp có CORS (Google Gemini, Groq, OpenRouter, OpenAI) hoặc tự dựng proxy. "
      + "(Lưu ý: nếu key sai thì vẫn ra lỗi này vì trình duyệt không đọc được phản hồi.)");
  }
  clearTimeout(tid);
  const txt = await res.text();
  if(!res.ok){
    let m = txt.slice(0, 300);
    try{ const j = JSON.parse(txt); m = (j.error && (j.error.message || j.error)) || (j.message) || m; }catch(e){}
    if(res.status === 401 || res.status === 403) throw new Error("API từ chối khóa (" + res.status + "): " + m);
    if(res.status === 404) throw new Error("Sai Base URL hoặc Model không tồn tại (404): " + m);
    if(res.status === 429) throw new Error("Hết hạn mức / quá nhiều yêu cầu (429). Thử lại sau ít phút hoặc đổi khóa.");
    throw new Error("API lỗi " + res.status + ": " + m);
  }
  let data;
  try{ data = JSON.parse(txt); }catch(e){ throw new Error("API trả về dữ liệu không phải JSON."); }
  const ch = data.choices && data.choices[0];
  const content = ch && (ch.message ? ch.message.content : ch.text);
  if(typeof content !== "string" || !content.trim()) throw new Error("API trả về nội dung rỗng.");
  return content;
}

function aiParseJSON(text){
  if(!text) throw new Error("Nội dung AI rỗng.");
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try{ return JSON.parse(s); }catch(e){}
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if(a >= 0 && b > a){ try{ return JSON.parse(s.slice(a, b + 1)); }catch(e){} }
  const c = s.indexOf("["), d = s.lastIndexOf("]");
  if(c >= 0 && d > c){ try{ return JSON.parse(s.slice(c, d + 1)); }catch(e){} }
  throw new Error("AI trả về không phải JSON hợp lệ.");
}

// ---------- Chuẩn bị dữ liệu chẩn đoán ----------
function aiClip(s, n){
  s = String(s == null ? "" : s).trim();
  return s.length > n ? s.slice(0, n) + "…" : s;
}
function aiTopicStatsOf(att){
  const m = {};
  att.details.forEach(d => {
    const r = d.ref || "?";
    const o = m[r] || (m[r] = { tot: 0, ok: 0, wrong: [] });
    o.tot++; if(d.ok) o.ok++; else o.wrong.push(d.id);
  });
  return m;
}
function aiGlobalTopicStats(){
  return HANDBOOK.map(h => {
    let n = 0, ok = 0;
    ALL_QS.filter(q => q[3] === h.id).forEach(q => { const st = ST.qstats[q[0]]; if(st){ n += st.n; ok += st.ok; } });
    return { id: h.id, n: n, ok: ok };
  });
}

const AI_SYSTEM_PROMPT =
  "Bạn là gia sư môn Lịch sử Đảng Cộng sản Việt Nam (học phần LLCT220514), chuyên chẩn đoán bài trắc nghiệm của sinh viên.\n" +
  "Nhiệm vụ: đọc dữ liệu bài làm và tiến độ được cung cấp, chỉ ra chính xác: (1) điểm mạnh; (2) chuyên đề còn yếu trong 15 chuyên đề s01–s15 (ưu tiên chuyên đề sai nhiều hoặc ít làm); " +
  "(3) lỗ hổng kiến thức cụ thể (sự kiện, mốc thời gian, tên văn kiện/nghị quyết, nhân vật, địa điểm...); (4) kế hoạch giải quyết ngắn gọn, khả thi.\n" +
  "Quy tắc: chỉ dựa trên dữ liệu được cung cấp, không bịa sự kiện; gọi người học là \"bạn\"; tiếng Việt; ngắn gọn, súc tích, đi thẳng vấn đề; " +
  "CHỈ trả về một đối tượng JSON hợp lệ theo đúng schema được yêu cầu, không bọc markdown, không thêm chữ nào ngoài JSON.";

function aiBuildPrompt(att){
  const L = [];
  const cfg = aiLoadCfg();
  const lean = cfg.lean !== false;
  const pct = att.total ? Math.round(att.score / att.total * 100) : 0;
  L.push("BÀI LÀM CẦN CHẨN ĐOÁN");
  L.push("- Chế độ: " + att.mode + " | Điểm: " + att.score + "/" + att.total + " (" + pct + "%) | Thời gian: " + fmtTime(att.sec) + " | Thời điểm: " + att.ts);
  L.push("- Theo khối: " + [1, 2, 3].map(b => { const a = att.details.filter(d => d.b === b); return "K" + b + " " + a.filter(d => d.ok).length + "/" + a.length; }).join(" · "));
  L.push("- Theo mức độ: " + [0, 1, 2].map(l => { const a = att.details.filter(d => d.l === l); return LVL_NAME[l] + " " + a.filter(d => d.ok).length + "/" + a.length; }).join(" · "));
  const ts = aiTopicStatsOf(att);
  L.push("- Theo chuyên đề trong lượt này: " + Object.keys(ts).sort().map(id => id + " " + (HB_MAP[id] ? HB_MAP[id].t : "") + " " + ts[id].ok + "/" + ts[id].tot).join(" · "));
  L.push("- Số câu đổi đáp án: " + att.details.filter(d => d.changes > 0).length + " · Gắn cờ: " + att.details.filter(d => d.flagged).length);

  const g = aiGlobalTopicStats();
  L.push("");
  L.push("TIẾN ĐỘ TOÀN CỤC (mọi lượt đã làm)");
  L.push("- Đã gặp: " + Object.keys(ST.seen).length + "/" + ALL_QS.length + " câu; đang sai: " + ST.wrongPool.length + " câu; số lượt: " + ST.attempts.length);
  L.push("- Tỉ lệ đúng theo chuyên đề: " + g.map(r => r.id + " " + r.ok + "/" + r.n + (r.n ? " (" + Math.round(r.ok / r.n * 100) + "%)" : " (chưa làm)")).join(" · "));

  L.push("");
  L.push("CÁC CÂU LÀM SAI / BỎ TRỐNG TRONG LƯỢT NÀY");
  const wrongsAll = att.details.filter(d => !d.ok);
  const wrongs = lean ? wrongsAll.slice(0, 10) : wrongsAll;
  if(!wrongs.length) L.push("(Không có — làm đúng hết)");
  wrongs.forEach(d => {
    const q = Q_MAP[d.id]; if(!q) return;
    L.push("- " + d.id + " [" + d.ref + " | " + LVL_NAME[d.l] + "]");
    L.push("  Hỏi: " + aiClip(q[4], lean ? 160 : 400));
    if(d.pick !== null && q[5][d.pick] !== undefined) L.push("  Bạn chọn: " + aiClip(q[5][d.pick], 100));
    L.push("  Đúng: " + aiClip(q[5][q[6]], 100));
    if(q[7] && !lean) L.push("  Giải thích: " + q[7]);
  });
  if(wrongsAll.length > wrongs.length) L.push("(Còn " + (wrongsAll.length - wrongs.length) + " câu sai khác, đã lược bớt để tiết kiệm token)");

  const weakIds = Object.keys(ts).filter(id => ts[id].ok < ts[id].tot)
    .concat(g.filter(r => r.n && (r.ok / r.n) < 0.8).map(r => r.id));
  const uniq = Array.from(new Set(weakIds)).filter(id => HB_MAP[id]).slice(0, lean ? 3 : 8);
  if(uniq.length){
    L.push("");
    L.push("SỔ TAY CÁC CHUYÊN ĐỀ CẦN CHÚ Ý");
    uniq.forEach(id => {
      const h = HB_MAP[id];
      L.push("### " + id + " — " + h.t + " (Khối " + h.b + ")");
      h.pts.slice(0, lean ? 3 : 6).forEach(p => L.push("- " + aiClip(p, lean ? 160 : 260)));
      if(h.trap) L.push("- Bẫy: " + aiClip(h.trap, lean ? 160 : 260));
    });
  }

  L.push("");
  L.push("Hãy trả về ĐÚNG một đối tượng JSON theo schema:");
  L.push('{"summary":"nhận xét chung 2-3 câu","strengths":["..."],'
    + '"weakTopics":[{"id":"s02","why":"vì sao yếu, dẫn chứng"}],'
    + '"gaps":["kiến thức còn thiếu"],'
    + '"plan":["việc cần làm"],'
    + '"focus":["s02","s05"]}');
  L.push("Trong đó weakTopics chỉ dùng id s01..s15; plan 3-5 bước ngắn; focus 1-3 mã chuyên đề nên luyện ngay. Trả lời ngắn gọn.");
  return L.join("\n");
}

function aiStrList(v, max){
  if(!Array.isArray(v)) return [];
  return v.map(x => {
    if(typeof x === "string") return x;
    if(x && typeof x === "object") return x.text || x.content || x.title || x.name || "";
    return "";
  }).map(x => aiClip(x, 400)).filter(Boolean).slice(0, max || 10);
}

function aiNormDiag(raw){
  raw = (raw && typeof raw === "object") ? raw : {};
  const diag = {
    summary: aiClip(typeof raw.summary === "string" ? raw.summary : (raw.nhan_xet || ""), 1200),
    strengths: aiStrList(raw.strengths || raw.diem_manh, 8),
    weakTopics: [],
    gaps: aiStrList(raw.gaps || raw.lo_hong, 12),
    plan: [],
    focus: []
  };
  const wt = raw.weakTopics || raw.weak_topics;
  if(Array.isArray(wt)){
    wt.forEach(w => {
      let id = "", name = "", why = "";
      if(typeof w === "string"){
        const m = w.match(/\bs\d{2}\b/i);
        id = m ? m[0].toLowerCase() : "";
        why = w;
      } else if(w && typeof w === "object"){
        const hay = String(w.id || w.topic || w.refId || w.ref || w.code || "") + " " + JSON.stringify(w);
        const m = hay.match(/\bs\d{2}\b/i);
        id = m ? m[0].toLowerCase() : "";
        name = aiClip(w.name || w.title || w.topic || "", 120);
        why = aiClip(w.why || w.reason || w.detail || w.note || "", 500);
      }
      if(!HB_MAP[id]) return;
      if(!name) name = HB_MAP[id].t;
      diag.weakTopics.push({ id: id, name: name, why: why || name });
    });
  }
  const pl = raw.plan || raw.ke_hoach;
  if(Array.isArray(pl)){
    pl.forEach(p => {
      if(typeof p === "string") diag.plan.push({ title: aiClip(p, 200), detail: "" });
      else if(p && typeof p === "object"){
        diag.plan.push({
          title: aiClip(p.title || p.step || p.action || p.name || p.task || "", 200),
          detail: aiClip(p.detail || p.how || p.desc || p.description || "", 500)
        });
      }
    });
    diag.plan = diag.plan.filter(p => p.title || p.detail).slice(0, 8);
  }
  const fc = raw.focus || raw.quizFocus;
  if(Array.isArray(fc)){
    diag.focus = Array.from(new Set(fc.map(x => {
      const m = String(x).match(/\bs\d{2}\b/i);
      return m ? m[0].toLowerCase() : "";
    }).filter(id => HB_MAP[id]))).slice(0, 3);
  }
  if(!diag.focus.length) diag.focus = diag.weakTopics.slice(0, 2).map(w => w.id);
  return diag;
}

// ---------- Chẩn đoán một lượt làm ----------
async function aiAnalyzeAttempt(attIdx, opts){
  opts = opts || {};
  const att = ST.attempts[attIdx];
  if(!att){ toast("Không tìm thấy lượt làm nào."); return null; }
  const cfg = aiLoadCfg();
  if(!cfg.key && !cfg.noKey){ toast("Chưa có API Key — vào tab 🤖 AI Gia sư để cấu hình."); return null; }
  if(aiBusy.analyzing){ toast("⏳ AI đang phân tích, chờ chút nhé."); return null; }
  aiBusy.analyzing = true;
  aiLastErr = "";
  aiRenderReview(attIdx);
  aiRenderTab();
  if(!opts.silent) toast("🤖 AI đang chẩn đoán bài làm...");
  try{
    const txt = await aiFetchChat([
      { role: "system", content: AI_SYSTEM_PROMPT },
      { role: "user", content: aiBuildPrompt(att) }
    ], { temperature: 0.25, timeout: 90000 });
    const raw = aiParseJSON(txt);
    const d = aiNormDiag(raw);
    if(!d.summary && !d.weakTopics.length && !d.gaps.length && !d.plan.length)
      throw new Error("AI trả về JSON thiếu nội dung chẩn đoán.");
    d.ts = new Date().toISOString();
    d.attTs = att.ts;
    d.model = cfg.model;
    d.score = att.score; d.total = att.total;
    d.mode = att.mode;
    d.qids = [];
    ST.aiLog = [d].concat((ST.aiLog || []).filter(x => x && x.attTs !== att.ts));
    if(ST.aiLog.length > 20) ST.aiLog = ST.aiLog.slice(0, 20);
    saveState();
    toast("🤖 Đã chẩn đoán xong và lưu kết quả.");
    return d;
  }catch(err){
    const m = err.message || "Lỗi gọi AI.";
    aiLastErr = m;
    toast("❌ " + m);
    aiRenderReview(attIdx, m);
    return null;
  }finally{
    aiBusy.analyzing = false;
    aiRenderReview(attIdx, aiLastErr || null);
    aiRenderTab();
  }
}

// ---------- Tạo câu hỏi mới bằng AI ----------
// Cấp ID tuần tự trong cùng một lô (kho chỉ được rebuild sau khi thêm xong)
function aiMaxIdNum(){
  let max = 200;
  ALL_QS.concat(ST.extraQs || []).forEach(q => {
    const m = /^Q(\d+)$/.exec(q[0]);
    if(m){ const n = parseInt(m[1], 10); if(n > max) max = n; }
  });
  return max;
}

function aiNormalizeQ(item, topicId, lvlWanted){
  if(!item || typeof item !== "object") return null;
  const q = String(item.q || item.question || item.cau_hoi || "").trim();
  let opts = item.options || item.opts || item.answers || item.dap_an;
  if(!Array.isArray(opts)) return null;
  opts = opts.map(o => String(o == null ? "" : o).trim());
  if(q.length < 12 || opts.length !== 4 || opts.some(o => !o)) return null;
  const ans = Number(item.ans);
  if(![0, 1, 2, 3].includes(ans)) return null;
  if(new Set(opts.map(norm)).size !== 4) return null;
  let level = Number(item.level);
  if(![0, 1, 2].includes(level)) level = (lvlWanted >= 0 ? lvlWanted : 0);
  const explain = aiClip(item.explain || item.exp || item.giai_thich || "", 600);
  return { q: q, opts: opts, ans: ans, level: level, explain: explain };
}

function aiBuildGenPrompt(topicId, count, lvlWanted, extraFocus){
  const h = HB_MAP[topicId];
  const L = [];
  L.push("Chuyên đề: " + h.id + " — " + h.t + " (Khối " + h.b + ")");
  L.push("Kiến thức chuẩn (Sổ tay):");
  h.pts.slice(0, 5).forEach(p => L.push("- " + aiClip(p, 200)));
  if(h.trap) L.push("Bẫy dễ nhầm: " + aiClip(h.trap, 200));
  const stems = ALL_QS.filter(q => q[3] === topicId).map(q => aiClip(q[4], 110)).slice(0, 12);
  if(stems.length){
    L.push("");
    L.push("Câu ĐÃ CÓ (không trùng ý):");
    stems.forEach(s => L.push("- " + s));
  }
  L.push("");
  L.push("Viết đúng " + count + " câu trắc nghiệm tiếng Việt, 4 đáp án, 1 đáp án đúng, 3 phương án nhiễu hợp lý.");
  L.push("- Bám Sổ tay; không câu mẹo, không 'tất cả các phương án', không hình ảnh; đáp án ngắn; giải thích 1 câu.");
  if(lvlWanted === 0) L.push("- Mức NHỚ (mốc thời gian, sự kiện, văn kiện, nhân vật).");
  else if(lvlWanted === 1) L.push("- Mức HIỂU (nội dung, ý nghĩa, nguyên nhân, so sánh).");
  else if(lvlWanted === 2) L.push("- Mức VẬN DỤNG (tình huống, liên hệ, phân tích).");
  else L.push("- Trộn đều Nhớ (0), Hiểu (1), Vận dụng (2).");
  if(extraFocus) L.push("- Người học yếu: " + aiClip(extraFocus, 300) + " — nhắm vào lỗ hổng này.");
  L.push("");
  L.push("Trả về ĐÚNG JSON: {\"questions\":[{\"q\":\"...\",\"options\":[\"A\",\"B\",\"C\",\"D\"],\"ans\":0,\"level\":0,\"explain\":\"...\"}]}");
  return L.join("\n");
}

async function aiGenerateQuestions(topicId, count, lvlWanted, opts){
  opts = opts || {};
  const h = HB_MAP[topicId];
  if(!h) throw new Error("Chuyên đề không hợp lệ.");
  if(!aiHasKey()) throw new Error("Chưa nhập API Key — vào tab 🤖 AI Gia sư để cấu hình.");
  const countN = Math.max(1, Math.min(10, Number(count) || 5));
  const sys = "Bạn là giáo viên ra đề trắc nghiệm môn Lịch sử Đảng Cộng sản Việt Nam (học phần LLCT220514), bám sát Sổ tay được cung cấp. "
    + "Chỉ trả về một đối tượng JSON hợp lệ, không bọc markdown, không thêm chữ ngoài JSON.";
  const user = aiBuildGenPrompt(topicId, countN, lvlWanted, opts.focus || "");
  const content = await aiFetchChat([
    { role: "system", content: sys },
    { role: "user", content: user }
  ], { temperature: 0.7, timeout: 150000 });
  const raw = aiParseJSON(content);
  const arr = Array.isArray(raw) ? raw : (raw && (raw.questions || raw.items || raw.cau_hoi)) || [];
  if(!Array.isArray(arr)) throw new Error("AI không trả về danh sách câu hỏi.");

  const seenStems = new Set(ALL_QS.map(q => norm(q[4])));
  const takenIds = new Set(ALL_QS.map(q => q[0]));
  let nextNum = aiMaxIdNum() + 1;
  const added = [];
  let bad = 0, dup = 0;
  arr.slice(0, countN + 3).forEach(item => {
    const q = aiNormalizeQ(item, topicId, lvlWanted);
    if(!q){ bad++; return; }
    const key = norm(q.q);
    if(seenStems.has(key)){ dup++; return; }
    if(added.length >= countN) return;
    seenStems.add(key);
    let nid;
    do { nid = "Q" + nextNum; nextNum++; } while(takenIds.has(nid));
    takenIds.add(nid);
    added.push([nid, Number(h.b), q.level, topicId, q.q, q.opts, q.ans, q.explain]);
  });
  if(!added.length) throw new Error("AI trả về câu không hợp lệ hoặc trùng câu đã có (bỏ qua " + (bad + dup) + "). Thử lại nhé.");
  ST.extraQs = (ST.extraQs || []).concat(added);
  rebuildBank();
  // Ghi nhận các ID vừa tạo vào lịch sử chẩn đoán gần nhất (nếu có)
  if(ST.aiLog && ST.aiLog[0] && opts.attachToLog){
    ST.aiLog[0].qids = (ST.aiLog[0].qids || []).concat(added.map(x => x[0])).slice(-20);
  }
  saveState();
  renderBackup(); renderSetup();
  return { added: added.map(x => x[0]), bad: bad, dup: dup };
}

// ---------- Giao diện tab AI ----------
function aiOpenHandbook(refId, attemptIdx, qId){
  if(!HB_MAP[refId]) return;
  if(attemptIdx !== undefined && attemptIdx !== null){ jumpToHandbook(refId, attemptIdx, qId); return; }
  retTarget = null;
  hbFilter = "ALL";
  $("hbSrch").value = "";
  document.querySelectorAll("#hbFlt button").forEach(b => b.classList.toggle("bp", b.dataset.hf === "ALL"));
  switchTab("tBook");
  setTimeout(() => {
    const card = document.getElementById("hb_" + refId);
    if(card){
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.remove("flash"); void card.offsetWidth; card.classList.add("flash");
    }
  }, 60);
}

function aiDiagHtml(d){
  if(!d) return "";
  let h = "";
  if(d.summary) h += '<div class="aiout" style="border-left:3px solid var(--n);padding-left:10px">' + esc(d.summary) + '</div>';
  if(d.strengths && d.strengths.length){
    h += '<h4>💪 Điểm mạnh</h4><ul>' + d.strengths.map(x => '<li>' + esc(x) + '</li>').join("") + '</ul>';
  }
  if(d.weakTopics && d.weakTopics.length){
    h += '<h4>🎯 Chỗ còn yếu / thiếu</h4>';
    d.weakTopics.forEach(w => {
      const hb = HB_MAP[w.id];
      h += '<div class="aiwt"><strong>💡 ' + esc((w.id || "") + " · " + (w.name || (hb ? hb.t : ""))) + '</strong>'
        + (w.why ? '<div style="color:var(--mut);margin-top:2px">' + esc(w.why) + '</div>' : '')
        + (hb ? '<button type="button" class="btn bsm bn" style="margin-top:6px" data-aijump="' + escA(w.id) + '">📖 Xem sổ tay</button>' : '')
        + '</div>';
    });
  }
  if(d.gaps && d.gaps.length){
    h += '<h4>🕳️ Kiến thức còn hổng</h4><ul>' + d.gaps.map(x => '<li>' + esc(x) + '</li>').join("") + '</ul>';
  }
  if(d.plan && d.plan.length){
    h += '<h4>🧭 Cách giải quyết</h4><ol style="margin:4px 0;padding-left:20px">'
      + d.plan.map(p => '<li><strong>' + esc(p.title || "") + '</strong>' + (p.detail ? ': ' + esc(p.detail) : '') + '</li>').join("") + '</ol>';
  }
  const focus = ((d.focus && d.focus.length ? d.focus : (d.weakTopics || []).map(w => w.id)) || []).filter(id => HB_MAP[id]);
  if(focus.length){
    h += '<div class="row" style="margin-top:10px">'
      + '<button type="button" class="btn bsm bp" data-aiact="practice" data-aifocus="' + escA(focus.join(",")) + '">🎯 Luyện ngay chuyên đề yếu (' + focus.join(", ") + ')</button>'
      + '<button type="button" class="btn bsm bn" data-aiact="gen" data-aifocus="' + escA(focus[0]) + '">➕ AI tạo 5 câu cho ' + esc(focus[0]) + '</button>'
      + '</div>';
  }
  return h;
}

function aiBindActions(container, d, attIdx){
  container.querySelectorAll("[data-aijump]").forEach(b => {
    b.onclick = () => aiOpenHandbook(b.dataset.aijump, (attIdx === undefined ? null : attIdx), null);
  });
  container.querySelectorAll('[data-aiact="practice"]').forEach(b => {
    b.onclick = () => {
      const ids = String(b.dataset.aifocus || "").split(",").filter(id => HB_MAP[id]);
      const pool = ALL_QS.filter(q => ids.includes(q[3]));
      if(!pool.length){ toast("Không có câu trong kho cho chuyên đề này."); return; }
      const list = pickPrioritized(pool, Math.min(30, pool.length));
      startQuiz("custom", list, "🎯 Luyện chuyên đề yếu: " + ids.join(", "));
    };
  });
  container.querySelectorAll('[data-aiact="gen"]').forEach(b => {
    b.onclick = () => aiGenFlow(b.dataset.aifocus, 5, -1, b);
  });
}

async function aiGenFlow(topicId, count, lvl, btn){
  const msg = $("aiGenMsg");
  if(!HB_MAP[topicId]) return;
  if(!aiHasKey()){ toast("Chưa có API Key — nhập ở khung cấu hình phía trên."); return; }
  if(aiBusy.generating){ toast("⏳ AI đang soạn câu, chờ chút nhé."); return; }
  aiBusy.generating = true;
  const note = $("aiGenNote") || $("aiGenMsg");
  let oldTxt = null;
  if(btn){ oldTxt = btn.textContent; btn.disabled = true; btn.textContent = "⏳ Đang soạn..."; }
  if(note) note.innerHTML = '<div style="color:var(--mut)">⏳ AI đang soạn ' + count + ' câu cho ' + esc(topicId) + ' — ' + esc(HB_MAP[topicId].t) + '...</div>';
  try{
    const focusWhy = (ST.aiLog && ST.aiLog[0] && ST.aiLog[0].weakTopics || [])
      .filter(w => w.id === topicId).map(w => w.why).join(" ");
    const res = await aiGenerateQuestions(topicId, count, lvl, { focus: focusWhy, attachToLog: true });
    toast("✅ AI đã tạo " + res.added.length + " câu mới (" + res.added[0] + "–" + res.added[res.added.length - 1] + ") và thêm vào kho!");
    if(note){
      note.innerHTML = '<div class="ab ok"><strong>✅ Đã thêm ' + res.added.length + ' câu vào kho:</strong> ' + esc(res.added.join(", "))
        + (res.bad + res.dup ? ' <span style="color:var(--mut)">(bỏ ' + (res.bad + res.dup) + ' câu lỗi/trùng)</span>' : '')
        + '<div class="row" style="margin-top:8px">'
          + '<button type="button" class="btn bsm bp" id="aiGenPractice">🎯 Luyện ngay ' + res.added.length + ' câu mới</button>'
        + '</div></div>';
      const pb = $("aiGenPractice");
      if(pb) pb.onclick = () => {
        const list = res.added.map(id => Q_MAP[id]).filter(Boolean);
        if(list.length) startQuiz("custom", list, "🤖 AI tạo câu mới — " + HB_MAP[topicId].t);
      };
    }
    aiRenderReview(curRevIdx);
  }catch(err){
    const m = err.message || "Lỗi gọi AI.";
    toast("❌ " + m);
    if(note) note.innerHTML = '<div class="ab no">❌ ' + esc(m) + '</div>';
  }finally{
    aiBusy.generating = false;
    if(btn && document.contains(btn)){ btn.disabled = false; btn.textContent = oldTxt || "➕"; }
    aiRenderTab(true);
  }
}

function aiRenderReview(attIdx, errMsg){
  const box = $("rAiBox");
  if(!box) return;
  const att = ST.attempts[attIdx];
  if(!att){ box.innerHTML = ""; return; }
  const d = (ST.aiLog || []).find(x => x && x.attTs === att.ts);
  const busy = aiBusy.analyzing;
  const cfg = aiLoadCfg();
  let h = "";
  if(!aiHasKey() && !d) h += '<div style="color:var(--mut)">Chưa cấu hình API Key. Vào tab <strong>🤖 AI Gia sư</strong> để nhập (khóa chỉ lưu trên máy này, không đưa lên GitHub).</div>';
  if(errMsg) h += '<div class="ab no" style="margin-bottom:8px">❌ ' + esc(errMsg) + '</div>';
  if(d){
    if(d.model) h += '<div style="font-size:12px;color:var(--mut);margin-bottom:8px">Model: ' + esc(d.model) + ' · Lưu lúc ' + new Date(d.ts).toLocaleString("vi-VN") + (d.qids && d.qids.length ? ' · Đã tạo ' + esc(d.qids.join(", ")) : '') + '</div>';
    h += aiDiagHtml(d);
  } else if(!busy && aiHasKey()){
    h += '<div style="color:var(--mut);margin-top:6px">Bấm <strong>🤖 Phân tích ngay</strong> để AI chỉ ra chỗ còn yếu/thiếu và cách giải quyết. Kết quả được lưu theo lượt làm này.</div>';
  }
  if(busy) h += '<div style="color:var(--mut);margin-top:6px">⏳ AI đang phân tích bài làm...</div>';
  box.innerHTML = h;
  aiBindActions(box, d, attIdx);
  const btn = $("rAiBtn");
  if(btn){
    btn.disabled = busy;
    btn.textContent = busy ? "⏳ Đang phân tích..." : (d ? "🔄 Phân tích lại" : "🤖 Phân tích ngay");
  }
}

let aiDiagAttIdx = null;
let aiLastErr = "";

function aiRenderTab(skipCfg){
  const tab = $("tAI");
  if(!tab) return;
  const cfg = aiLoadCfg();
  if(!skipCfg){
    const ps = $("aiPreset");
    if(ps && !ps.options.length){
      ps.innerHTML = Object.keys(AI_PRESETS).map(k => '<option value="' + k + '">' + esc(AI_PRESETS[k].name) + '</option>').join("");
    }
    if(ps) ps.value = cfg.preset;
    if($("aiBase")) $("aiBase").value = cfg.base;
    if($("aiModel")) $("aiModel").value = cfg.model;
    if($("aiKey")) $("aiKey").value = cfg.key;
    if($("aiAuto")) $("aiAuto").checked = cfg.auto;
    if($("aiLean")) $("aiLean").checked = cfg.lean !== false;
    if($("aiNoKey")) $("aiNoKey").checked = !!cfg.noKey;
  }
  if($("aiState")){
    const on = aiHasKey();
    $("aiState").textContent = on ? "Đã kết nối · " + cfg.model : "Chưa cấu hình";
    $("aiState").className = "pill " + (on ? "pg" : "pr");
  }
  // Chọn lượt làm
  const sel = $("aiAttSel");
  if(sel){
    const cur = (aiDiagAttIdx === null || aiDiagAttIdx === undefined) ? 0 : aiDiagAttIdx;
    sel.innerHTML = ST.attempts.length
      ? ST.attempts.map((a, i) => '<option value="' + i + '">Lượt #' + (ST.attempts.length - i) + ' — ' + esc(aiClip(a.mode, 40)) + ' — ' + a.score + '/' + a.total + ' (' + Math.round(a.score / a.total * 100) + '%) · ' + new Date(a.ts).toLocaleString("vi-VN") + '</option>').join("")
      : '<option value="">(Chưa có lượt làm nào)</option>';
    if(ST.attempts.length) sel.value = String(Math.min(cur, ST.attempts.length - 1));
  }
  // Khung chẩn đoán
  const diag = $("aiDiag");
  if(diag){
    if(!ST.attempts.length){
      diag.innerHTML = '<div style="color:var(--mut);font-size:13.5px">Chưa có lượt làm nào — hãy làm một đề rồi quay lại đây để AI chẩn đoán.</div>';
    } else {
      const idx = (aiDiagAttIdx === null || aiDiagAttIdx === undefined) ? 0 : aiDiagAttIdx;
      const att = ST.attempts[idx];
      const d = att ? (ST.aiLog || []).find(x => x && x.attTs === att.ts) : null;
      if(aiBusy.analyzing) diag.innerHTML = '<div style="color:var(--mut);font-size:13.5px">⏳ AI đang phân tích...</div>';
      else {
        const errBanner = aiLastErr ? '<div class="ab no" style="margin-bottom:8px">❌ ' + esc(aiLastErr) + '</div>' : '';
        if(d) diag.innerHTML = errBanner + aiDiagHtml(d);
        else if(aiLastErr) diag.innerHTML = errBanner + '<div style="color:var(--mut);font-size:13.5px">Bấm <strong>🤖 Phân tích lượt đang chọn</strong> để thử lại (hoặc vào Lịch sử → Xem lại → 🤖 Phân tích ngay).</div>';
        else diag.innerHTML = '<div style="color:var(--mut);font-size:13.5px">Lượt này chưa có chẩn đoán. Bấm <strong>🤖 Phân tích lượt đang chọn</strong> (hoặc vào Lịch sử → Xem lại → 🤖 Phân tích ngay).</div>';
      }
      const box = diag;
      aiBindActions(box, d, idx);
    }
  }
  // Tạo câu hỏi
  const gs = $("aiGenTopic");
  if(gs && !gs.options.length){
    gs.innerHTML = HANDBOOK.map(h => '<option value="' + h.id + '">' + h.id + ' · ' + esc(h.t) + ' (K' + h.b + ')</option>').join("");
  }
  // Lịch sử chẩn đoán
  const hist = $("aiHist");
  if(hist){
    const log = ST.aiLog || [];
    if(!log.length){
      hist.innerHTML = '<div style="color:var(--mut);font-size:13.5px">Chưa có chẩn đoán nào được lưu. Mỗi lần AI phân tích sẽ lưu tại đây (tối đa 20 mục, kèm trong file Xuất tiến độ).</div>';
    } else {
      hist.innerHTML = "";
      log.forEach((d, i) => {
        const div = document.createElement("div");
        div.className = "hist bet";
        div.innerHTML = '<div style="min-width:0"><strong>🤖 ' + new Date(d.ts).toLocaleString("vi-VN") + '</strong>'
          + '<div style="font-size:12px;color:var(--mut)">' + esc((d.model || "") + (d.score != null ? ' · ' + d.score + '/' + d.total : '')) + '</div>'
          + '<div style="font-size:13px;margin-top:4px">' + esc(aiClip(d.summary || "", 180)) + '</div></div>'
          + '<div class="row"><button type="button" class="btn bsm" data-aihist="' + i + '">Xem →</button></div>';
        hist.appendChild(div);
      });
      hist.querySelectorAll("[data-aihist]").forEach(b => {
        b.onclick = () => {
          const d = (ST.aiLog || [])[Number(b.dataset.aihist)];
          if(!d) return;
          const idx = ST.attempts.findIndex(a => a.ts === d.attTs);
          if(idx >= 0){
            aiDiagAttIdx = idx;
            if($("aiAttSel")) $("aiAttSel").value = String(idx);
          }
          if($("aiDiag")) { $("aiDiag").innerHTML = aiDiagHtml(d); aiBindActions($("aiDiag"), d, idx >= 0 ? idx : null); }
          if($("aiDiag")) $("aiDiag").scrollIntoView({ behavior: "smooth", block: "start" });
        };
      });
    }
  }
}

// ---------- Gắn sự kiện UI ----------
function aiInitUI(){
  const ps = $("aiPreset");
  if(ps) ps.onchange = () => {
    const p = AI_PRESETS[ps.value];
    if(p && ps.value !== "custom"){
      if($("aiBase")) $("aiBase").value = p.base;
      if($("aiModel")) $("aiModel").value = p.model;
    }
  };
  const saveBtn = $("aiSave");
  if(saveBtn) saveBtn.onclick = () => {
    const cfg = {
      preset: $("aiPreset") ? $("aiPreset").value : "custom",
      base: ($("aiBase").value || "").trim(),
      model: ($("aiModel").value || "").trim(),
      key: ($("aiKey").value || "").trim(),
      auto: $("aiAuto") ? $("aiAuto").checked : false,
      noKey: $("aiNoKey") ? $("aiNoKey").checked : false,
      lean: $("aiLean") ? $("aiLean").checked : true
    };
    if(cfg.base && !/^https?:\/\//i.test(cfg.base)){ toast("❌ Base URL phải bắt đầu bằng https://"); return; }
    if(!cfg.noKey && !cfg.key && (cfg.base && !/workers\.dev/i.test(cfg.base))){ toast("⚠️ Chưa có API Key — nếu dùng Worker giấu key thì tick ô 'Giấu API Key trong Worker'."); return; }
    if(aiSaveCfg(cfg)){
      toast("💾 Đã lưu cấu hình AI (chỉ trên máy này).");
      aiRenderTab();
    }
  };
  const testBtn = $("aiTest");
  if(testBtn) testBtn.onclick = async () => {
    const msg = $("aiCfgMsg");
    if(!aiHasKey()){ toast("Hãy nhập Base URL, Model và API Key rồi bấm Lưu cấu hình trước."); return; }
    testBtn.disabled = true;
    const old = testBtn.textContent; testBtn.textContent = "⏳ Đang kiểm tra...";
    if(msg) msg.textContent = "";
    try{
      const out = await aiFetchChat([
        { role: "system", content: "Bạn là trợ lý kiểm tra kết nối. Chỉ trả lời đúng một từ: OK" },
        { role: "user", content: "ping" }
      ], { temperature: 0, timeout: 30000 });
      if(msg) msg.innerHTML = '<span style="color:var(--g);font-weight:700">✅ Kết nối thành công</span> — model ' + esc(aiLoadCfg().model) + ' trả lời: ' + esc(aiClip(out, 60));
      toast("✅ API hoạt động bình thường!");
    }catch(err){
      if(msg) msg.innerHTML = '<span style="color:var(--r);font-weight:700">❌ ' + esc(err.message || "Lỗi kết nối") + '</span>';
      toast("❌ " + (err.message || "Lỗi kết nối"));
    }finally{
      testBtn.disabled = false; testBtn.textContent = old;
    }
  };
  // Lấy danh sách model từ /models (giúp chọn đúng tên model)
  const modelsBtn = $("aiModels");
  if(modelsBtn) modelsBtn.onclick = async () => {
    const msg = $("aiCfgMsg");
    const cfg = aiLoadCfg();
    if(!cfg.base){ toast("Nhập Base URL rồi bấm Lưu cấu hình trước."); return; }
    if(!cfg.key && !cfg.noKey){ toast("Nhập API Key (hoặc tick ô giấu key trong Worker) rồi lưu cấu hình."); return; }
    modelsBtn.disabled = true; const oldTxt = modelsBtn.textContent; modelsBtn.textContent = "⏳";
    try{
      const mh = cfg.key ? { "Authorization": "Bearer " + cfg.key } : {};
      const res = await fetch(cfg.base.replace(/\/+$/, "") + "/models", { headers: mh });
      if(!res.ok) throw new Error("HTTP " + res.status);
      const j = await res.json();
      const ids = (j.data || j.models || []).map(m => m.id || m.name).filter(Boolean).map(s => String(s).replace(/^models\//, ""));
      if(!ids.length) throw new Error("danh sách rỗng");
      const dl = $("aiModelList");
      if(dl) dl.innerHTML = ids.map(id => '<option value="' + escA(id) + '"></option>').join("");
      if(msg) msg.innerHTML = '<span style="color:var(--g);font-weight:700">✅ Tìm thấy ' + ids.length + ' model</span> — bấm vào ô Model để chọn (vd: ' + esc(ids.slice(0, 3).join(", ")) + ')';
      toast("✅ Đã tải " + ids.length + " model — bấm vào ô Model để chọn.");
    }catch(err){
      const m = err && err.name === "TypeError" ? "Không gọi được /models (CORS?) — nhà cung cấp này có thể không cho gọi từ trình duyệt." : (err.message || "Lỗi");
      if(msg) msg.innerHTML = '<span style="color:var(--r);font-weight:700">❌ ' + esc(m) + '</span>';
    }finally{ modelsBtn.disabled = false; modelsBtn.textContent = oldTxt; }
  };
  // Mã Cloudflare Worker proxy (thêm CORS; tùy chọn giấu API key trong Worker)
  const workerCode = [
    "// Cloudflare Worker — CORS proxy cho Lich Su Dang (nhan/nha cung cap tuy y)",
    "// Chỉnh 2 dòng UPSTREAM và SECRET dưới đây rồi Deploy.",
    "const UPSTREAM = 'https://api.kivonel.dev';   // đổi thành cổng API của bạn (không kèm /v1)",
    "const SECRET   = '';                          // dán key API vào đây để GIẤU key; để '' nếu client tự gửi key",
    "",
    "export default {",
    "  async fetch(req) {",
    "    const u = new URL(req.url);",
    "    const cors = {",
    "      'Access-Control-Allow-Origin': req.headers.get('Origin') || '*',",
    "      'Access-Control-Allow-Headers': 'authorization,content-type',",
    "      'Access-Control-Allow-Methods': 'POST,GET,OPTIONS',",
    "      'Vary': 'Origin'",
    "    };",
    "    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });",
    "    const h = { 'Content-Type': 'application/json' };",
    "    h['Authorization'] = SECRET ? 'Bearer ' + SECRET : (req.headers.get('Authorization') || '');",
    "    const r = await fetch(UPSTREAM + u.pathname + u.search, {",
    "      method: req.method,",
    "      headers: h,",
    "      body: ['GET','HEAD'].includes(req.method) ? undefined : await req.text()",
    "    });",
    "    const out = new Response(r.body, r);",
    "    Object.entries(cors).forEach(([k, v]) => out.headers.set(k, v));",
    "    return out;",
    "  }",
    "}"
  ].join("\n");
  const wc = $("aiWorkerCode");
  if(wc) wc.textContent = workerCode;
  const cw = $("aiCopyWorker");
  if(cw) cw.onclick = () => { copyText(workerCode); toast("📋 Đã sao chép mã Worker — dán vào Cloudflare Workers rồi Deploy."); };
  const auto = $("aiAuto");
  if(auto) auto.onchange = () => {
    const cfg = aiLoadCfg(); cfg.auto = auto.checked; aiSaveCfg(cfg);
    toast(cfg.auto ? "🤖 Sẽ tự chẩn đoán AI sau mỗi lần nộp bài." : "Đã tắt tự động chẩn đoán.");
  };
  const leanEl = $("aiLean");
  if(leanEl) leanEl.onchange = () => {
    const cfg = aiLoadCfg(); cfg.lean = leanEl.checked; aiSaveCfg(cfg);
    toast(cfg.lean ? "🪶 Đã bật tiết kiệm token — gửi ít dữ liệu hơn." : "Đã tắt tiết kiệm token — AI nhận đủ dữ liệu hơn.");
  };
  const nkEl = $("aiNoKey");
  if(nkEl) nkEl.onchange = () => {
    const cfg = aiLoadCfg(); cfg.noKey = nkEl.checked; aiSaveCfg(cfg);
    if(cfg.noKey) toast("🔒 Sẽ không gửi API Key từ trình duyệt — Worker phải tự gắn key (SECRET).");
  };
  const sel = $("aiAttSel");
  if(sel) sel.onchange = () => {
    aiDiagAttIdx = sel.value === "" ? null : Number(sel.value);
    aiRenderTab(true);
  };
  const diagBtn = $("aiDiagBtn");
  if(diagBtn) diagBtn.onclick = () => {
    const idx = (aiDiagAttIdx === null || aiDiagAttIdx === undefined) ? 0 : aiDiagAttIdx;
    aiAnalyzeAttempt(idx);
  };
  const genBtn = $("aiGenBtn");
  if(genBtn) genBtn.onclick = () => {
    aiGenFlow($("aiGenTopic").value, Number($("aiGenCnt").value) || 5, Number($("aiGenLvl").value));
  };
  const rBtn = $("rAiBtn");
  if(rBtn) rBtn.onclick = () => aiAnalyzeAttempt(curRevIdx);
  aiRenderTab();
}

// Tự chẩn đoán sau khi nộp bài (nếu bật trong cấu hình và đã có khóa)
function aiAfterSubmit(attIdx){
  const cfg = aiLoadCfg();
  aiRenderReview(attIdx);
  if(cfg.auto && cfg.base && cfg.model && (cfg.key || cfg.noKey)){
    // Lưu ý: gọi chính bằng sự kiện nộp bài — không cần người dùng bấm
    setTimeout(() => { aiAnalyzeAttempt(attIdx, { silent: false }); }, 300);
  }
}

aiInitUI();
