import { CATS, loadClassifier, classify } from './classifier.js';

const C = window.LF_CONFIG;
const $ = id => document.getElementById(id);
const configured = !C.SUPABASE_URL.includes('YOUR-PROJECT');
const db = configured ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY) : null;
$('setup').hidden = configured;
$('ver').textContent = C.VERSION;

let shelves = { '의류': 'A칸', '물병·텀블러': 'B칸', '필기구·필통': 'C칸', '책·공책': 'D칸', '전자기기·소품': 'E칸', '기타': 'F칸' };
let current = null;      // { blob, ai, category, corrected }
let firstShotAt = null;  // 처음 찍은 시각 (등록 시간 재기, 성공 기준 S3)
let filter = '전체';

// ---------- 탭 ----------
document.querySelectorAll('.tab').forEach(t => t.onclick = () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === t));
  ['reg', 'list', 'staff'].forEach(id => $(id).hidden = id !== t.dataset.tab);
  if (t.dataset.tab === 'list') loadList();
});

// ---------- F-07 [AI] 보관실 이용 예상 (문 열림 모델) ----------
fetch('model/door_model.json').then(r => r.json()).then(m => {
  const now = new Date(), h = now.getHours(), weekend = [0, 6].includes(now.getDay());
  const el = $('busy');
  if (h < 7 || h > 22) { el.textContent = '지금은 밤 시간 · 보관실 이용이 거의 없어요'; return; }
  const n = weekend ? m.weekend : m.weekday;
  el.textContent = `지금 예상 이용 시간당 약 ${Math.round(n)}회 · ${n >= 10 ? '붐비는 편' : '한산한 편'}`;
  el.classList.toggle('hi', n >= 10);
}).catch(() => {});

// ---------- 칸 정보 ----------
async function loadShelves() {
  if (!db) return;
  const { data } = await db.from('shelves').select('category, shelf_name');
  if (data && data.length) shelves = Object.fromEntries(data.map(s => [s.category, s.shelf_name]));
}

// ---------- F-01 [AI] 찍기 → 분류 → 칸 보여 주기 ----------
let modelReady = false;
loadClassifier(C.MODEL).then(name => {
  modelReady = true; $('modelSt').textContent = `분류 모델 준비됨 (${name})`;
  $('snap').disabled = !$('video').srcObject;
}).catch(e => { $('modelSt').textContent = '분류 모델을 불러오지 못했어요: ' + e.message; });

$('camOn').onclick = async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    const v = $('video'); v.srcObject = stream; await v.play();
    $('camHint').hidden = true; $('canvas').hidden = true; v.hidden = false;
    $('snap').disabled = !modelReady;
  } catch (e) { $('modelSt').textContent = '카메라를 켤 수 없어요. "사진 파일 올리기"를 써 주세요.'; }
};

function drawToCanvas(src, w, h) {
  const cv = $('canvas'), s = Math.min(1, 640 / Math.max(w, h));
  cv.width = Math.round(w * s); cv.height = Math.round(h * s);
  cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
  $('video').hidden = true; cv.hidden = false; $('camHint').hidden = true;
  return cv;
}

$('snap').onclick = () => { const v = $('video'); analyze(drawToCanvas(v, v.videoWidth, v.videoHeight)); };
// v1.1: 카메라 화면을 눌러도 찍기
$('video').onclick = () => { if (!$('snap').disabled) $('snap').click(); };
$('file').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => analyze(drawToCanvas(img, img.naturalWidth, img.naturalHeight));
  img.src = URL.createObjectURL(f); e.target.value = '';
};

async function analyze(cv) {
  if (!modelReady) return;
  firstShotAt = firstShotAt || performance.now();
  $('result').hidden = false; $('regMsg').textContent = ''; $('resMain').innerHTML = '<p class="muted">분류하는 중…</p>';
  const ai = await classify(cv);
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.85));
  current = { blob, ai, category: null, corrected: false };
  const sure = ai.category !== '빈 화면' && ai.prob >= C.CONFIDENCE_MIN;
  if (sure) choose(ai.category, false);
  else {
    $('resMain').innerHTML = `<div class="retry">${ai.category === '빈 화면' ? '물건이 보이지 않아요.' : '잘 모르겠어요.'} 다시 찍어 주세요 · 또는 종류를 직접 골라 주세요</div>`;
    showPick(true); $('save').disabled = true;
  }
}

function choose(cat, byHand) {
  current.category = cat; current.corrected = byHand && cat !== current.ai.category;
  const p = Math.round(current.ai.prob * 100);
  $('resMain').innerHTML = `<div class="answer"><span class="cat">${cat}</span><span>→</span><span class="shelf">${shelves[cat]}</span></div>
    ${byHand ? '<p class="muted">직접 고른 종류예요</p>' : `<div class="bar"><i style="width:${p}%"></i></div><p class="muted">확률 ${p}% · ${Math.round(current.ai.ms)}ms</p>`}
    <p><b>${shelves[cat]}</b>에 물건을 놓고 이름을 적어 등록해 주세요.</p>`;
  showPick(false); $('save').disabled = !$('finder').value.trim();
}

function showPick(on) {
  $('pickWrap').hidden = !on; $('wrong').hidden = on;
  $('pickBtns').innerHTML = CATS.map(c => `<button class="chip" data-c="${c}">${c}</button>`).join('');
  $('pickBtns').querySelectorAll('.chip').forEach(b => b.onclick = () => choose(b.dataset.c, true));
}
$('wrong').onclick = () => showPick(true);
$('finder').oninput = () => { $('save').disabled = !(current && current.category && $('finder').value.trim()); };
// v1.1: 이름 칸에서 Enter로 등록
$('finder').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && !$('save').disabled) $('save').click(); };

// ---------- F-02 등록 ----------
$('save').onclick = async () => {
  if (!db) { msg('regMsg', 'config.js 설정이 필요해요', 'err'); return; }
  $('save').disabled = true; msg('regMsg', '등록하는 중…');
  try {
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const up = await db.storage.from('item-photos').upload(path, current.blob, { contentType: 'image/jpeg' });
    if (up.error) throw up.error;
    const row = {
      category: current.category, ai_category: current.ai.category, ai_prob: current.ai.prob,
      corrected: current.corrected, model: current.ai.model, photo_path: path,
      finder_name: $('finder').value.trim(), app_version: C.VERSION,
      reg_seconds: (performance.now() - firstShotAt) / 1000
    };
    const { error } = await db.from('items').insert(row);
    if (error) throw error;
    msg('regMsg', `등록됐어요. ${shelves[current.category]}에 놓아 주세요. 고마워요!`, 'ok');
    current = null; firstShotAt = null; $('finder').value = '';
    $('pickWrap').hidden = true;
  } catch (e) { msg('regMsg', '등록하지 못했어요: ' + e.message, 'err'); $('save').disabled = false; }
};
function msg(id, t, cls = '') { const el = $(id); el.textContent = t; el.className = 'msg ' + cls; }

// ---------- F-03 목록 · F-04 회수 · F-06 오래된 물건 ----------
$('filters').innerHTML = ['전체', ...CATS].map(c => `<button class="chip${c === filter ? ' on' : ''}" data-c="${c}">${c}</button>`).join('');
$('filters').querySelectorAll('.chip').forEach(b => b.onclick = () => {
  filter = b.dataset.c;
  $('filters').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b));
  loadList();
});

async function loadList() {
  if (!db) { $('listMsg').textContent = 'config.js 설정이 필요해요'; return; }
  $('listMsg').textContent = '불러오는 중…';
  let q = db.from('items_public').select('*').eq('status', '보관 중').order('created_at', { ascending: false });
  if (filter !== '전체') q = q.eq('category', filter);
  const { data, error } = await q;
  if (error) { $('listMsg').textContent = '목록을 불러오지 못했어요: ' + error.message; return; }
  $('listMsg').textContent = `보관 중 ${data.length}개`;
  const old = Date.now() - C.OLD_DAYS * 864e5;
  $('grid').innerHTML = data.map(it => {
    const url = db.storage.from('item-photos').getPublicUrl(it.photo_path).data.publicUrl;
    const d = new Date(it.created_at);
    return `<div class="card"><img src="${url}" alt="${it.category}" loading="lazy">
      <div class="body"><span class="shelfTag">${it.shelf_name} · ${it.category}</span>
      <span class="muted">${d.getMonth() + 1}/${d.getDate()} 등록</span>
      ${d.getTime() < old ? `<span class="old">${C.OLD_DAYS}일 넘게 보관 중</span>` : ''}
      <div class="take"><input placeholder="내 이름" maxlength="20" data-i="${it.id}"><button class="btn main" data-i="${it.id}">가져갔음</button></div></div></div>`;
  }).join('');
  // v1.1: 이름 칸에서 Enter로 '가져갔음'
  $('grid').querySelectorAll('input[data-i]').forEach(inp => inp.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing) $('grid').querySelector(`button[data-i="${inp.dataset.i}"]`).click();
  });
  $('grid').querySelectorAll('button[data-i]').forEach(b => b.onclick = async () => {
    const name = $('grid').querySelector(`input[data-i="${b.dataset.i}"]`).value.trim();
    if (!name) { alert('이름을 적어 주세요'); return; }
    // v1.1: 가져가기 전에 한 번 더 확인 (피드백: 너무 쉽게 가져감)
    if (!confirm(`${name} 님이 이 물건을 가져가나요?\n이름과 시각이 선생님 기록에 남아요.`)) return;
    b.disabled = true;
    const { error } = await db.rpc('pick_up', { p_item: +b.dataset.i, p_name: name });
    if (error) { alert('기록하지 못했어요: ' + error.message); b.disabled = false; return; }
    loadList();
  });
}

// ---------- F-05 선생님 기록 화면 ----------
let staffItems = [], staffPicks = [];
$('loginBtn').onclick = async () => {
  if (!db) { msg('loginMsg', 'config.js 설정이 필요해요', 'err'); return; }
  const { error } = await db.auth.signInWithPassword({ email: $('email').value, password: $('pw').value });
  if (error) { msg('loginMsg', '로그인하지 못했어요', 'err'); return; }
  loadRecords();
};
$('logout').onclick = async () => { await db.auth.signOut(); $('records').hidden = true; $('login').hidden = false; };

async function loadRecords() {
  const [a, b] = await Promise.all([
    db.from('items').select('*').order('created_at', { ascending: false }),
    db.from('pickups').select('*').order('picked_at', { ascending: false })
  ]);
  staffItems = a.data || []; staffPicks = b.data || [];
  $('login').hidden = true; $('records').hidden = false;
  const n = staffItems.length, aiOk = staffItems.filter(x => !x.corrected).length;
  const secs = staffItems.map(x => x.reg_seconds).filter(x => x != null);
  const under60 = secs.filter(x => x <= 60).length;
  $('stats').innerHTML = `<div>등록<b>${n}건</b></div><div>회수<b>${staffPicks.length}건</b></div>
    <div>AI 종류를 그대로 쓴 비율<b>${n ? Math.round(aiOk / n * 100) : 0}%</b><span class="muted">${aiOk}/${n}</span></div>
    <div>1분 안에 등록<b>${secs.length ? Math.round(under60 / secs.length * 100) : 0}%</b><span class="muted">${under60}/${secs.length}</span></div>`;
  const cols = ['id', 'created_at', 'category', 'ai_category', 'ai_prob', 'corrected', 'finder_name', 'reg_seconds', 'status', 'app_version'];
  $('tItems').innerHTML = '<tr>' + cols.map(c => `<th>${c}</th>`).join('') + '</tr>' +
    staffItems.map(r => '<tr>' + cols.map(c => `<td>${c === 'ai_prob' ? (+r[c]).toFixed(2) : c === 'reg_seconds' && r[c] != null ? (+r[c]).toFixed(1) : (r[c] ?? '')}</td>`).join('') + '</tr>').join('');
}
function csv(rows, name) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const text = '\ufeff' + [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click();
}
$('csvItems').onclick = () => csv(staffItems, 'items.csv');
$('csvPick').onclick = () => csv(staffPicks, 'pickups.csv');

loadShelves();
