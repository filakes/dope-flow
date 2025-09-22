// =========================================================
// DopeFlow — Logs-only storage + Multi-stim streaks (picker-free)
// =========================================================

// ---------- Model parameters ----------
const TAU_POS_MIN = 60;
const TAU_NEG_MIN = 90;
const K_ART = 0.9;
const K_NAT = 0.25;

const BAND_UPPER = 80;
const BAND_LOWER = -20;

// ---------- Activity catalog ----------
const activityScores = {
  'Nicotine (cigarette)': {score: 85, type: 'A'},
  'Nicotine (vape)': {score: 70, type: 'A'},
  'Nicotine (pouch/Zyn)': {score: 60, type: 'A'},
  'Cannabis (vape/smoke)': {score: 80, type: 'A'},
  'Alcohol (drinks)': {score: 65, type: 'A'},
  'Porn': {score: 75, type: 'A'},
  'Social media binge': {score: 75, type: 'A'},
  'Gaming binge': {score: 75, type: 'A'},
  'Online shopping': {score: 60, type: 'A'},
  'Gambling': {score: 85, type: 'A'},
  'Junk food': {score: 70, type: 'A'},
  'Sugar binge': {score: 60, type: 'A'},
  'Notifications (doomscroll)': {score: 50, type: 'A'},
  'Negative commute': {score: 35, type: 'A'},

  'Gym / workout': {score: 50, type: 'N'},
  'Run / cycling': {score: 50, type: 'N'},
  'Tennis (match/training)': {score: 45, type: 'N'},
  'Stretching / mobility': {score: 20, type: 'N'},
  'Cold shower': {score: 25, type: 'N'},
  'Meditation / breathwork': {score: 15, type: 'N'},
  'Music listening': {score: 30, type: 'N'},
  'Social connection': {score: 35, type: 'N'},
  'Work/study (flow)': {score: 40, type: 'N'},
  'Sunlight / outside': {score: 20, type: 'N'},
  'Light walk': {score: 20, type: 'N'},
  'Reading': {score: 25, type: 'N'},
  'House chores': {score: 15, type: 'N'},
  'Healthy meal': {score: 35, type: 'N'},
  'Healthy snack': {score: 20, type: 'N'},
  'Coffee': {score: 35, type: 'N'},
  'Tea': {score: 20, type: 'N'},
  'Nap / sleep': {score: 10, type: 'N'},
  'Positive commute': {score: 20, type: 'N'}
};

// ---------- Landing media (unchanged) ----------
const videos = [
  { title: 'Dr. Anna Lembke on Dopamine', description: 'This is a solid overview of the pleasure-opponent process as described by Stanford neuropshychiatrist and author Anna Lembke.', url: 'https://www.youtube.com/watch?v=n2u8Z1HeKD8' },
  { title: "'Dopamine Detox' by Felix Miske", description: 'YouTuber Felix Miske describes undergoing dopamine detoxes to rewire individaul reward systems.', url: 'https://www.youtube.com/watch?v=_X5GzKRGKYc' },
  { title: "'Dopamine Loading' by HKU Student Matthew Smith", description: "Matthew Smith discusses the concept of 'stacking' natural stimulants", url: 'https://www.youtube.com/watch?v=jyLXcy5SGd8' },
  { title: 'Dr. Lembke Interview on The Diary of a CEO', description: "Dr. Lembke gives an in-depth interview on her book 'Dopamine Nation'", url: 'https://www.youtube.com/watch?v=R6xbXOp7wDA' }
];

const booksAndArticles = [
  { title: 'Dopamine Nation', description: "Core read. Dr. Anna Lembke's take on the pleasure-pain balance and addiction.", url: 'https://www.goodreads.com/book/show/55723020-dopamine-nation', image: 'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1629679336i/55723020.jpg' },
  { title: 'Your Brain on Porn', description: 'Resource on the neuroscience of porn addiction and recovery by Gary Wilson.', url: 'https://www.goodreads.com/book/show/23121356-your-brain-on-porn', image: 'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1409262236i/23121356.jpg' },
  { title: 'The Social Dilemma', description: 'A documentary exploring the dark side of social media and how it affects mental health at a society-wide scale', url: 'https://www.thesocialdilemma.com/', image: 'https://upload.wikimedia.org/wikipedia/en/2/27/Social_dilemma_xlg.jpg' },
  { title: 'The Brain Code', description: "The under-the-hood logic powering our brains", url: 'https://www.goodreads.com/en/book/show/202515985-the-brain-code', image: 'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1700630643i/202515985.jpg'}
];

// ---------- App state ----------
let log = [];          // in-memory entries for the selected date
let lastSeries = null; // cached simulation result

// ---------- Storage keys ----------
const DAYS_INDEX_KEY = 'dopeflow_days_index';
const DAYLOG_PREFIX  = 'dopeflow_daylog:';   // + YYYY-MM-DD
const LAST_ACTIVITY_KEY = 'dopeflow_last_activity';

// ---------- Small utils ----------
function pad2(n){ return (n<10?'0':'')+n; }
function fmt(t){ return pad2(t.getHours())+':'+pad2(t.getMinutes()); }
function minutesBetween(a,b){ return Math.max(0, Math.round((b-a)/60000)); }
function storageOk(){ try{ localStorage.setItem('__df_test__','1'); localStorage.removeItem('__df_test__'); return true; } catch { return false; } }
function ymd(d = new Date()){ return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`; }
function getSelectedDateKey(){ const el = document.getElementById('dateInput'); return (el && el.value) ? el.value : ymd(); }
function setTodayDate(){ const el = document.getElementById('dateInput'); if (el && !el.value) el.value = ymd(); }
function daysDiff(aStr, bStr){ // aStr is previous date, bStr is later date
  const a = new Date(aStr + 'T00:00:00'), b = new Date(bStr + 'T00:00:00');
  return Math.round((b - a) / (24*60*60*1000));
}

function showToast(msg){
  let el = document.getElementById('dfToast');
  if(!el){
    el = document.createElement('div');
    el.id = 'dfToast';
    Object.assign(el.style, {
      position: 'fixed', bottom: '18px', right: '18px',
      maxWidth: '70vw', padding: '10px 14px', borderRadius: '10px',
      background: 'rgba(0,0,0,0.8)', color: '#fff', fontSize: '14px',
      lineHeight: '1.3', zIndex: 9999, boxShadow: '0 6px 18px rgba(0,0,0,0.25)',
      opacity: '0', transition: 'opacity .25s ease'
    });
    document.body.appendChild(el);
  }
  el.textContent = msg;
  requestAnimationFrame(()=>{ el.style.opacity = '1'; });
  clearTimeout(el._t);
  el._t = setTimeout(()=>{ el.style.opacity = '0'; }, 1500);
}

// ---- Coming Soon modal helpers ----
function setupComingSoonModal(){
  const modal = document.getElementById('comingSoonModal');
  if (!modal) return;
  const closeBtn = document.getElementById('soonClose');

  function close(){
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    document.removeEventListener('keydown', onEsc);
  }
  function onEsc(e){ if (e.key === 'Escape') close(); }

  // Close on backdrop click
  modal.addEventListener('click', (e)=>{ if (e.target === modal) close(); });
  // Close on button click
  closeBtn?.addEventListener('click', close);

  // Expose opener
  window.showComingSoon = function(){
    modal.classList.add('show');
    modal.removeAttribute('aria-hidden');
    document.addEventListener('keydown', onEsc);
    closeBtn?.focus();
  };
}


// ---------- Time grid ----------
function buildTimeGrid(){
  const today = new Date();
  const start = new Date(today); start.setHours(6,0,0,0);
  const end = new Date(today); end.setHours(24,0,0,0);
  const labels=[];
  for(let d=new Date(start); d<=end; d=new Date(d.getTime()+30*60000)){
    labels.push(fmt(d));
  }
  return labels;
}

// =========================================================
// Storage: single source of truth (per-day logs only)
// =========================================================
function loadDaysIndex(){ try { return JSON.parse(localStorage.getItem(DAYS_INDEX_KEY)) ?? []; } catch { return []; } }
function saveDaysIndex(arr){ localStorage.setItem(DAYS_INDEX_KEY, JSON.stringify(Array.from(new Set(arr)))); }

function serializeLog(entries){ return entries.map(e => ({ t: fmt(e.time), a: e.activity })); }
function deserializeLog(rows){ return (rows||[]).map(r=>{ const d=new Date(); const p=(r.t||'').split(':'); d.setHours(parseInt(p[0]||'0',10), parseInt(p[1]||'0',10), 0, 0); return { time:d, activity:r.a }; }); }

function saveDayToStorage(dateKey, entries){
  localStorage.setItem(DAYLOG_PREFIX + dateKey, JSON.stringify(serializeLog(entries)));
  const idx = loadDaysIndex();
  if(!idx.includes(dateKey)){ idx.push(dateKey); saveDaysIndex(idx); }
}
function loadDayFromStorage(dateKey){
  try { const raw = localStorage.getItem(DAYLOG_PREFIX + dateKey); return deserializeLog(raw ? JSON.parse(raw) : []); }
  catch { return []; }
}
function listSavedDatesDesc(){ return loadDaysIndex().slice().sort((a,b)=> a<b ? 1 : (a>b ? -1 : 0)); }
function setLastActivity(activity){ if (activity) localStorage.setItem(LAST_ACTIVITY_KEY, activity); }
function getLastActivity(){ return localStorage.getItem(LAST_ACTIVITY_KEY) || ''; }
// Delete an entire saved day: remove the log and drop the date from the index.
function deleteDayFromStorage(dateKey){
  try {
    localStorage.removeItem(DAYLOG_PREFIX + dateKey);
  } catch {/* ignore */}

  const idx = loadDaysIndex();
  if (!Array.isArray(idx) || idx.length === 0) return;

  const next = idx.filter(d => d !== dateKey);
  saveDaysIndex(next);
}

// =========================================================
// STREAKS — compute for every stim at once (picker-free)
// =========================================================

/**
 * Build presence indexes for fast streak computation.
 * - perStim: Map stim -> Set<YYYY-MM-DD> days where it appears
 * - perDate: Map date -> { hasNat:boolean, hasArt:boolean }
 * - lastSeen: Map stim -> most recent date it appears
 */
function buildPresenceIndex(datesDesc, loadFn){
  const perStim = new Map();
  const perDate = new Map();
  const lastSeen = new Map();

  for(const dateKey of datesDesc){
    const entries = loadFn(dateKey);
    const stimsToday = new Set(entries.map(e => e.activity));
    let hasNat = false, hasArt = false;

    for(const stim of stimsToday){
      const meta = activityScores[stim];
      if(!meta) continue;

      if(!perStim.has(stim)) perStim.set(stim, new Set());
      perStim.get(stim).add(dateKey);

      if(!lastSeen.has(stim)) lastSeen.set(stim, dateKey); // first time we encounter (most recent due to desc iteration)
      if(meta.type === 'N') hasNat = true; else if(meta.type === 'A') hasArt = true;
    }
    perDate.set(dateKey, { hasNat, hasArt });
  }
  return { perStim, perDate, lastSeen };
}

/** Current streak for a stim: walk from most recent saved day backward, require exact day-to-day continuity, stop at first gap/miss. */
function currentStreakForStim(stim, datesDesc, perStim){
  const daysSet = perStim.get(stim);
  if(!daysSet || datesDesc.length === 0) return 0;

  let streak = 0;
  let prevDate = null; // later date
  for(const dateKey of datesDesc){
    if(prevDate && daysDiff(dateKey, prevDate) !== 1) break; // gap between dates
    if(!daysSet.has(dateKey)) break;
    streak += 1;
    prevDate = dateKey;
  }
  return streak;
}

/** Rollup streaks: Any Nat-stim day; Clean (no Art-stims) day. */
function currentRollupStreak(datesDesc, perDate, predicate){
  let streak = 0;
  let prevDate = null;
  for(const dateKey of datesDesc){
    if(prevDate && daysDiff(dateKey, prevDate) !== 1) break;
    const flags = perDate.get(dateKey) || { hasNat:false, hasArt:false };
    if(!predicate(flags)) break;
    streak += 1;
    prevDate = dateKey;
  }
  return streak;
}

/** Compute current streaks for all stims and rollups. */
function computeAllCurrentStreaks(){
  const datesDesc = listSavedDatesDesc();
  const { perStim, perDate, lastSeen } = buildPresenceIndex(datesDesc, loadDayFromStorage);

  const nat = [], art = [];
  for(const stim of perStim.keys()){
    const meta = activityScores[stim];
    const count = currentStreakForStim(stim, datesDesc, perStim);
    if(count <= 0) continue; // current streaks only
    const last = lastSeen.get(stim) || '';
    const row = { stim, count, last };
    if(meta?.type === 'N') nat.push(row); else art.push(row);
  }

  // Sort: by count desc, then by recency (more recent first), then alpha.
  const byRank = (a,b) => (b.count - a.count) || ( (a.last===b.last)? 0 : (listSavedDatesDesc().indexOf(a.last) - listSavedDatesDesc().indexOf(b.last)) ) || a.stim.localeCompare(b.stim);
  nat.sort(byRank); art.sort(byRank);

  // Rollups
  const anyNatStreak = currentRollupStreak(datesDesc, perDate, f => f.hasNat);
  const cleanStreak  = currentRollupStreak(datesDesc, perDate, f => !f.hasArt);

  return { nat, art, anyNatStreak, cleanStreak, datesDesc, perStim };
}

// =========================================================
// Simulation / Chart (unchanged from your simplified build)
// =========================================================
function simulate(entries, labels){
  const eventTimes = entries.map(e=>fmt(e.time));
  const unionLabels = Array.from(new Set([...labels, ...eventTimes])).sort();

  let pos = 0, opp = 0, lastTime = null;
  const nameMap = {}, typeMap = {};
  const POS=[], OPP=[], NET=[];

  for(let i=0;i<unionLabels.length;i++){
    const L = unionLabels[i];
    const now = new Date();
    const h = parseInt(L.slice(0,2),10), m=parseInt(L.slice(3,5),10);
    now.setHours(h,m,0,0);

    if(lastTime){
      const dt = minutesBetween(lastTime, now);
      pos *= Math.exp(-dt/TAU_POS_MIN);
      opp *= Math.exp(-dt/TAU_NEG_MIN);
    }

    const hits = entries.filter(e => fmt(e.time)===L);
    if(hits.length){
      for(const e of hits){
        const meta = activityScores[e.activity];
        if(!meta) continue;
        pos += meta.score;
        opp += (meta.type==='A' ? K_ART : K_NAT) * meta.score;
        nameMap[L] = e.activity;
        typeMap[L] = meta.type;
      }
    }

    POS.push(pos);
    OPP.push(-opp);
    NET.push(pos - opp);
    unionLabels[i] = L;
    lastTime = now;
  }

  return { labels: unionLabels, POS, OPP, NET, nameMap, typeMap };
}

// ---------- Chart init ----------
const ctx = document.getElementById('dopamineChart')?.getContext('2d');
const chart = ctx ? new Chart(ctx, {
  type: 'line',
  data: { labels: [], datasets: [
    { label: 'Homeostasis (Lower)', data: [], borderColor: 'rgba(0,0,0,0)', pointRadius: 0 },
    { label: 'Homeostasis (Upper)', data: [], borderColor: 'rgba(0,0,0,0)', backgroundColor: 'rgba(79,142,246,0.12)', fill: '-1', pointRadius: 0 },
    { label: 'Net Balance', data: [], borderColor: '#0b1220', pointBackgroundColor: [], pointRadius: 4, tension: .25 },
    { label: 'Pleasure', data: [], borderColor: '#4f8ef6', pointRadius: 0, tension: .25 },
    { label: 'Opponent', data: [], borderColor: '#ff6b6b', pointRadius: 0, tension: .25 }
  ]},
  options: {
    responsive: true, maintainAspectRatio: true,
    scales: {
      x: { grid: { color: 'rgba(0,0,0,0.06)' }, ticks: { color: '#5b6b88' } },
      y: { beginAtZero: false, suggestedMin: -120, suggestedMax: 140, grid: { color: 'rgba(0,0,0,0.06)' }, ticks: { color: '#5b6b88' } }
    },
    plugins: {
      legend: { display: true, labels: { color: '#5b6b88' } },
      tooltip: { callbacks: { label: (ctx)=>{
        const ds = ctx.dataset; const label = ctx.label || '';
        if(ds.label.startsWith('Homeostasis')) return 'Homeostatic zone';
        const val = (ctx.parsed && ctx.parsed.y!=null) ? ctx.parsed.y.toFixed(1) : '';
        if(ds.label === 'Net Balance'){
          const name = ds._nameMap ? ds._nameMap[label] : '';
          const typ = ds._typeMap ? ds._typeMap[label] : '';
          const tag = typ ? (typ==='A'?'(Art-stim)':'(Nat-stim)') : '';
          return (name? (name+' '+tag+' — ') : '') + 'Net: ' + val;
        }
        return ds.label + ': ' + val;
      }}}
    }
  }
}) : null;

// ---------- Chart update ----------
function updateChart(){
  if(!chart) return;
  const grid = buildTimeGrid();
  const series = simulate(log, grid);
  lastSeries = series;

  const labels = series.labels;
  chart.data.labels = labels;

  // Band
  chart.data.datasets[0].data = labels.map(()=>BAND_LOWER);
  chart.data.datasets[1].data = labels.map(()=>BAND_UPPER);

  // Traces
  chart.data.datasets[2].data = series.NET;
  chart.data.datasets[2].pointBackgroundColor = labels.map(L=> series.typeMap[L]==='A'? '#ff6b6b' : (series.typeMap[L]==='N'? '#4f8ef6' : 'rgba(0,0,0,0)') );
  chart.data.datasets[2]._nameMap = series.nameMap;
  chart.data.datasets[2]._typeMap = series.typeMap;

  chart.data.datasets[3].data = series.POS;
  chart.data.datasets[4].data = series.OPP;

  // Auto-scale Y
  const vals = [...series.NET, ...series.POS, ...series.OPP, BAND_LOWER, BAND_UPPER].filter(v=>v!=null);
  const minY = Math.min(...vals, -120);
  const maxY = Math.max(...vals, 140);
  chart.options.scales.y.min = Math.floor((minY-20)/10)*10;
  chart.options.scales.y.max = Math.ceil((maxY+20)/10)*10;

  chart.update();
}

// ---------- Exports ----------
function toCSVRow(vals){ return vals.map(v => {
  if (v == null) return '';
  const s = String(v);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}).join(','); }

function saveCSV(){
  if(!lastSeries || !chart || !chart.data || !chart.data.labels) return;
  const labels = chart.data.labels;
  const { POS, OPP, NET, nameMap, typeMap } = lastSeries;

  let lines = ['time,pleasure,opponent_plotted,net,stim,type'];
  for(let i=0;i<labels.length;i++){
    const t = labels[i] ?? '';
    const pos = (POS[i] != null) ? POS[i].toFixed(4) : '';
    const opp = (OPP[i] != null) ? OPP[i].toFixed(4) : '';
    const net = (NET[i] != null) ? NET[i].toFixed(4) : '';
    const stim = nameMap[t] ?? '';
    const typ = typeMap[t] ?? '';
    lines.push(toCSVRow([t, pos, opp, net, stim, typ]));
  }
  const blob = new Blob([lines.join('\r\n')], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const now = new Date();
  const fn = `dopeflow-${now.getFullYear()}${pad2(now.getMonth()+1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}.csv`;
  a.href = url; a.download = fn; document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
}

function savePNG(){
  if(!chart) return;
  const url = chart.toBase64Image('image/png', 1.0);
  const a = document.createElement('a');
  const now = new Date();
  const fn = `dopeflow-${now.getFullYear()}${pad2(now.getMonth()+1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}.png`;
  a.href = url; a.download = fn; document.body.appendChild(a); a.click(); document.body.removeChild(a);
}

// =========================================================
// FLOW UI RENDERING (picker-free)
// =========================================================

function uniqActivities(entries){
  return Array.from(new Set(entries.map(e => e.activity).filter(a => !!a)));
}

/** Render chips, lists, rollups, and Top Streak pill based on saved history. */
function renderFlowUI(){
  const chipsEl = document.getElementById('flowTodayChips');
  const natList = document.getElementById('flowNatList');
  const artList = document.getElementById('flowArtList');
  const rollups = document.getElementById('flowRollups');
  const topPill = document.getElementById('flowTopPill');
  if(!chipsEl || !natList || !artList || !rollups) return;

  // Compute streaks for all stims from storage
  const { nat, art, anyNatStreak, cleanStreak, datesDesc, perStim } = computeAllCurrentStreaks();

  // ---- (A) Top Streak pill (overall across Nat + Art) ----
  if (topPill) {
    const topNat = nat[0] || null;
    const topArt = art[0] || null;

    let top = null; // { stim, count, type: 'N'|'A' }
    if (topNat && topArt) {
      if (topNat.count > topArt.count) top = { ...topNat, type: 'N' };
      else if (topArt.count > topNat.count) top = { ...topArt, type: 'A' };
      else {
        // tie: prefer Nat, then alphabetical
        const pick = (topNat.stim.localeCompare(topArt.stim) <= 0) ? topNat : topArt;
        top = { ...pick, type: (pick === topNat ? 'N' : 'A') };
      }
    } else if (topNat) top = { ...topNat, type: 'N' };
    else if (topArt) top = { ...topArt, type: 'A' };

    if (top) {
      topPill.classList.toggle('is-art', top.type === 'A');
      topPill.style.display = 'inline-flex';
      topPill.innerHTML = `
        <span aria-hidden="true">🏆</span>
        <span class="label">Top streak:</span>
        <span class="name">${top.stim}</span>
        <span class="badge">${top.count}-day</span>
      `;
    } else {
      topPill.style.display = 'none';
      topPill.innerHTML = '';
    }
  }

  // ---- (B) Chips for the selected date (persisted) ----
  const selectedKey = getSelectedDateKey();
  const saved = loadDayFromStorage(selectedKey);
  const todays = uniqActivities(saved);

  chipsEl.innerHTML = '';
  if(todays.length){
    todays.forEach(stim=>{
      const count = currentStreakForStim(stim, datesDesc, perStim);
      const chip = document.createElement('span');
      chip.className = 'flow-chip';
      const name = document.createElement('span'); name.textContent = stim;
      const badge = document.createElement('span'); badge.className='badge'; badge.textContent = `${count}-day`;
      chip.appendChild(name); chip.appendChild(badge);
      chipsEl.appendChild(chip);
    });
  } else {
    const empty = document.createElement('small');
    empty.style.color = 'var(--muted)';
    empty.textContent = 'No saved stims on this day yet. Add some and click “Save Day.”';
    chipsEl.appendChild(empty);
  }

  // ---- (C) Top lists (current streaks only) ----
  function fillList(targetEl, arr){
    targetEl.innerHTML = '';
    if(!arr.length){
      const li = document.createElement('li');
      const name = document.createElement('span'); name.className='name'; name.textContent = '—';
      const count = document.createElement('span'); count.className='count'; count.textContent = '0-day';
      li.appendChild(name); li.appendChild(count); targetEl.appendChild(li); return;
    }
    arr.slice(0,5).forEach((r, idx)=>{
      const li = document.createElement('li');
      if (idx === 0) li.classList.add('top'); // make #1 look like a pill
      const name = document.createElement('span'); name.className='name'; name.textContent = r.stim;
      const count = document.createElement('span'); count.className='count'; count.textContent = `${r.count}-day`;
      li.appendChild(name); li.appendChild(count); targetEl.appendChild(li);
    });
  }
  fillList(natList, nat);
  fillList(artList, art);

  // ---- (D) Rollups ----
  rollups.innerHTML = '';
  const r1 = document.createElement('div'); r1.className='roll';
  const r1L = document.createElement('span'); r1L.className='label'; r1L.textContent='Any Nat-stim';
  const r1V = document.createElement('span'); r1V.className='value'; r1V.textContent=`${anyNatStreak}-day`;
  r1.appendChild(r1L); r1.appendChild(r1V);

  const r2 = document.createElement('div'); r2.className='roll';
  const r2L = document.createElement('span'); r2L.className='label'; r2L.textContent='Clean (no Art-stims)';
  const r2V = document.createElement('span'); r2V.className='value'; r2V.textContent=`${cleanStreak}-day`;
  r2.appendChild(r2L); r2.appendChild(r2V);

  rollups.appendChild(r1); rollups.appendChild(r2);
}


// =========================================================
// Sidebar actions (unchanged add/delete/clear/save)
// =========================================================
function setNow(){ const el=document.getElementById('timeInput'); if(el) el.value = fmt(new Date()); }

function addActivity() {
  const act = document.getElementById('activitySelect')?.value;
  const timeStr = document.getElementById('timeInput')?.value;
  if (!act || !timeStr) return;

  const d = new Date();
  const p = timeStr.split(':');
  d.setHours(parseInt(p[0], 10), parseInt(p[1], 10), 0, 0);

  log.push({ time: d, activity: act });
  updateChart();
  showToast(`Added to ${getSelectedDateKey()} — remember to "Save Day" ✓`);
}

function clearDay(){
  log = [];
  updateChart();
}

let deleteMode=false; const delBtn = document.getElementById('toggleDelete');
if(delBtn){
  delBtn.addEventListener('click', ()=>{
    deleteMode=!deleteMode;
    delBtn.setAttribute('aria-pressed', String(deleteMode));
    delBtn.textContent = deleteMode ? 'Delete Mode: ON (click a Net Balance point)' : 'Enable Delete Mode';
  });
}

document.getElementById('dopamineChart')?.addEventListener('click', (evt) => {
  if (!deleteMode || !chart) return;
  const pts = chart.getElementsAtEventForMode(evt, 'nearest', { intersect: true }, false);
  if (!pts.length) return;
  const p = pts[0];
  const ds = chart.data.datasets[p.datasetIndex];
  if (!ds || ds.label !== 'Net Balance') return;
  const label = chart.data.labels[p.index];
  const name = ds._nameMap ? ds._nameMap[label] : null;
  if (!label || !name) return;
  log = log.filter(e => !(fmt(e.time) === label && e.activity === name));
  updateChart();
  showToast('Removed entry (not saved yet) ✓');
});

// Save Day = only persistence point
const saveBtn = document.getElementById('saveDayBtn');
if (saveBtn){
  saveBtn.addEventListener('click', ()=>{
    const key = getSelectedDateKey();
    try {
      if (log.length === 0) {
        // Delete-on-empty-save: remove this day from history entirely
        deleteDayFromStorage(key);
        // Keep in-memory log empty and refresh views
        updateFlowUIAndChart();
        showToast(`Removed day ${key} ✓`);
        console.log(`[DopeFlow] Removed empty day ${key}`);
      } else {
        // Normal save
        saveDayToStorage(key, log);
        setLastActivity(log[log.length - 1].activity);
        updateFlowUIAndChart();
        showToast(`Saved ${log.length} entr${log.length===1?'y':'ies'} for ${key} ✓`);
        console.log(`[DopeFlow] Saved ${log.length} entries for ${key}`);
      }
    } catch (e) {
      console.error('Save failed:', e);
      alert('Save failed — local storage may be blocked in this browser/context.');
    }
  });
}


function updateFlowUIAndChart(){
  // Rebuild chart for current in-memory log and refresh streak UI from storage
  updateChart();
  renderFlowUI();
}

// =========================================================
// Landing (unchanged)
// =========================================================
function generateVideoCards() {
  const videoList = document.getElementById('video-list');
  if (videoList) {
    let html = '';
    videos.forEach(video => {
      html += `
        <a href="${video.url}" target="_blank" class="video-card">
          <h3>${video.title}</h3>
          <p>${video.description}</p>
        </a>
      `;
    });
    videoList.innerHTML = html;
  }
}
function getYouTubeVideoId(url) {
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? match[2] : null;
}
function loadVideoThumbnails() {
  const videoListContainer = document.getElementById('video-list');
  if (videoListContainer) {
    const videoHTML = videos.map(video => {
      const videoId = getYouTubeVideoId(video.url);
      if (videoId) {
        return `
          <a href="${video.url}" target="_blank" class="video-item">
            <img src="https://img.youtube.com/vi/${videoId}/hqdefault.jpg" alt="${video.title}">
            <div class="video-title">${video.title}</div>
          </a>
        `;
      }
      return '';
    }).join('');
    videoListContainer.innerHTML = videoHTML;
  }
}
function loadReads() {
  const readsListContainer = document.getElementById('reads-list');
  if (readsListContainer) {
    const readsHTML = booksAndArticles.map(item => {
      return `
        <a href="${item.url}" target="_blank" class="read-item">
          <img src="${item.image}" alt="${item.title} cover">
          <div class="read-title">${item.title}</div>
        </a>
      `;
    }).join('');
    readsListContainer.innerHTML = readsHTML;
  }
}
function goHome() {
  const landing = document.getElementById('landing');
  const info = document.getElementById('info');
  const app = document.getElementById('app');
  const resources = document.getElementById('resources');
  const booksArticles = document.getElementById('books-articles');
  const ourStory = document.getElementById('our-story');

  if (landing) landing.style.display = 'block';
  if (info) info.style.display = 'block';
  if (resources) resources.style.display = 'block';
  if (booksArticles) booksArticles.style.display = 'block';
  if (ourStory) ourStory.style.display = 'block';
  if (app) app.classList.add('hidden');

  loadVideoThumbnails();
  loadReads();
}
(function wireLanding(){
  const landingSections = document.querySelectorAll('#landing, #info, #resources, #books-articles, #our-story');
  const appEl = document.getElementById('app');
  const useToolBtn = document.getElementById('useToolBtn');
  const moreInfoBtn = document.getElementById('moreInfoBtn');
  const homeBtn = document.getElementById('homeBtn');

  document.querySelectorAll('[data-launch]').forEach(btn => {
    btn.addEventListener('click', () => useToolBtn && useToolBtn.click());
  });

  if (homeBtn) homeBtn.addEventListener('click', goHome);
  if (useToolBtn) {
    useToolBtn.addEventListener('click', () => {
      landingSections.forEach(section => { if (section) section.style.display = 'none'; });
      if (appEl) { appEl.classList.remove('hidden'); appEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
  }
  if (moreInfoBtn) {
    moreInfoBtn.addEventListener('click', () => {
      const info = document.getElementById('info');
      if (info) info.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
})();

// ---------- Boot ----------
document.addEventListener('DOMContentLoaded', () => {
  if (!storageOk()) console.error('DopeFlow: localStorage unavailable. Saving is disabled by the browser/context.');

  setTodayDate();
  setNow();

  // Load saved entries for initially selected date
  log = loadDayFromStorage(getSelectedDateKey());
  updateChart();

  // React to date changes: load from storage, render chart, refresh flow UI
  const dateEl = document.getElementById('dateInput');
  if (dateEl){
    dateEl.addEventListener('change', ()=>{
      log = loadDayFromStorage(getSelectedDateKey());
      updateFlowUIAndChart(); // renders chips from saved day and recomputes streaks
    });
  }

  // Populate landing tiles
  generateVideoCards();
  loadVideoThumbnails();
  loadReads();

  // Coming Soon modal + trigger wiring
  setupComingSoonModal();
  [
    'waitlistBtn',        // Sign-Up for Mobile App Waitlist (landing)
    'tutorialWatchLink',  // How It Works -> Tutorial "Watch video"
    'story21Link',        // The Story -> 21 Days of Flowing my Dope(amine)
    'privacyLink'         // The Story -> Privacy Policy
  ].forEach(id=>{
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', (e)=>{
      e.preventDefault(); // stop navigation (even if there's an href)
      window.showComingSoon && window.showComingSoon();
    });
  });


  // Initial Flow UI render
  renderFlowUI();
});

// Expose for inline handlers
window.setNow = setNow;
window.addActivity = addActivity;
window.clearDay = clearDay;
window.saveCSV = saveCSV;
window.savePNG = savePNG;
window.goHome = goHome;
