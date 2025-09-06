// =========================================================
// DopeFlow — Model + Chart + Landing Interactions
// =========================================================

// =====================
//  LEMBKE MODEL (documented)
//  We track three signals over time:
//    1) POS(t): Pleasure accumulator from stims, decays with TAU_POS
//    2) OPP(t): Opponent-process (after-cost) accumulator, decays with TAU_NEG
//    3) NET(t) = POS(t) - OPP(t)
//  ART stims inject a large opponent component; NAT stims inject a smaller one.
// =====================

// --- Tunable parameters ---
const TAU_POS_MIN = 60;   // pleasure decay time-constant (minutes)
const TAU_NEG_MIN = 90;   // opponent-process decay time-constant (minutes)
const K_ART = 0.9;        // fraction of ART score that becomes opponent dip
const K_NAT = 0.25;       // fraction of NAT score that becomes opponent dip

// Homeostatic band (visual guide only)
const BAND_UPPER = 80;
const BAND_LOWER = -20;

// --- Scores & types ---
const activityScores = {
  // ART-STIMS (fast/high)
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

  // NAT-STIMS (effortful/protective)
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

// List of videos to display on the landing page
const videos = [
  {
    title: 'Dr. Anna Lembke on Dopamine',
    description: 'This is a solid overview of the pleasure-opponent process as described by Stanford neuropshychiatrist and author Anna Lembke.',
    url: 'https://www.youtube.com/watch?v=n2u8Z1HeKD8'
  },
  {
    title: "'Dopamine Detox' by Felix Miske",
    description: 'YouTuber Felix Miske describes undergoing dopamine detoxes to rewire individaul reward systems.',
    url: 'https://www.youtube.com/watch?v=_X5GzKRGKYc'
  }, {
    title: "'Dopamine Loading' by HKU Student Matthew Smith",
    description: "Matthew Smith discusses the concept of 'stacking' natural stimulants",
    url: 'https://www.youtube.com/watch?v=jyLXcy5SGd8'
  }, {
    title: 'Dr. Lembke Interview on The Diary of a CEO',
    description: "Dr. Lembke gives an in-depth interview on her book 'Dopamine Nation'",
    url: 'https://www.youtube.com/watch?v=R6xbXOp7wDA'
  }
];



// ===== State =====
let log = [];           // user entries for the day
let lastSeries = null;  // captured series for export

// ===== Helpers =====
function pad2(n){ return (n<10?'0':'')+n; }
function fmt(t){ return pad2(t.getHours())+':'+pad2(t.getMinutes()); }
function minutesBetween(a,b){ return Math.max(0, Math.round((b-a)/60000)); }

// Build a 30-min time grid for band & sampling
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

// Core simulation (returns POS, OPP, NET as aligned series)
function simulate(entries, labels){
  const eventTimes = entries.map(e=>fmt(e.time));
  const unionLabels = Array.from(new Set([...labels, ...eventTimes])).sort();

  let pos = 0; // pleasure accumulator
  let opp = 0; // opponent accumulator
  let lastTime = null;

  const nameMap = {}; const typeMap = {};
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
        const k = (meta.type==='A') ? K_ART : K_NAT;
        opp += k * meta.score;
        nameMap[L] = e.activity;
        typeMap[L] = meta.type;
      }
    }

    POS.push(pos);
    OPP.push(-opp); // plot as negative to visualize dip
    NET.push(pos - opp);
    unionLabels[i] = L;
    lastTime = now;
  }

  return { labels: unionLabels, POS, OPP, NET, nameMap, typeMap };
}

// ===== Chart setup =====
const ctx = document.getElementById('dopamineChart')?.getContext('2d');
const chart = ctx ? new Chart(ctx, {
  type: 'line',
  data: { labels: [], datasets: [
    // 0: Lower band (hidden line)
    { label: 'Homeostasis (Lower)', data: [], borderColor: 'rgba(0,0,0,0)', pointRadius: 0 },
    // 1: Upper band (fills to previous to create shaded zone)
    { label: 'Homeostasis (Upper)', data: [], borderColor: 'rgba(0,0,0,0)', backgroundColor: 'rgba(79,142,246,0.12)', fill: '-1', pointRadius: 0 },
    // 2: Net Balance
    { label: 'Net Balance', data: [], borderColor: '#0b1220', pointBackgroundColor: [], pointRadius: 4, tension: .25 },
    // 3: Pleasure (POS)
    { label: 'Pleasure', data: [], borderColor: '#4f8ef6', pointRadius: 0, tension: .25 },
    // 4: Opponent (shown down)
    { label: 'Opponent', data: [], borderColor: '#ff6b6b', pointRadius: 0, tension: .25 }
  ]},
  options: {
    responsive: true, 
    maintainAspectRatio: true,
    scales: {
      x: { grid: { color: 'rgba(0,0,0,0.06)' }, ticks: { color: '#5b6b88' } },
      y: { beginAtZero: false, suggestedMin: -120, suggestedMax: 140, grid: { color: 'rgba(0,0,0,0.06)' }, ticks: { color: '#5b6b88' } }
    },
    plugins: {
      legend: { display: true, labels: { color: '#5b6b88' } },
      tooltip: {
        callbacks: {
          label: function(ctx){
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
          }
        }
      }
    }
  }
}) : null;

// ===== UI actions =====
function setNow(){ const el=document.getElementById('timeInput'); if(el) el.value = fmt(new Date()); }
function addActivity(){
  const act = document.getElementById('activitySelect')?.value;
  const timeStr = document.getElementById('timeInput')?.value; if(!act || !timeStr) return;
  const d=new Date(); const p=timeStr.split(':'); d.setHours(parseInt(p[0],10), parseInt(p[1],10), 0, 0);
  log.push({ time:d, activity:act });
  updateChart();
}
function clearDay(){ log=[]; updateChart(); }

// Delete mode (click point on Net Balance to remove)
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
  if (!ds || ds.label !== 'Net Balance') return; // only allow deletes from Net Balance points
  const label = chart.data.labels[p.index];
  const name = ds._nameMap ? ds._nameMap[label] : null;
  if (!label || !name) return;
  log = log.filter(e => !(fmt(e.time) === label && e.activity === name));
  updateChart();
});

// ===== Update chart =====
function updateChart(){
  if(!chart) return;
  const grid = buildTimeGrid();
  const series = simulate(log, grid);
  lastSeries = series; // keep the latest series for exports

  const labels = series.labels;
  chart.data.labels = labels;

  // Band
  const lower = labels.map(()=>BAND_LOWER);
  const upper = labels.map(()=>BAND_UPPER);
  chart.data.datasets[0].data = lower;
  chart.data.datasets[1].data = upper;

  // Traces
  chart.data.datasets[2].data = series.NET; // Net Balance
  chart.data.datasets[2].pointBackgroundColor = labels.map(L=> series.typeMap[L]==='A'? '#ff6b6b' : (series.typeMap[L]==='N'? '#4f8ef6' : 'rgba(0,0,0,0)') );
  chart.data.datasets[2]._nameMap = series.nameMap; // for tooltip/delete
  chart.data.datasets[2]._typeMap = series.typeMap; // for tooltip

  chart.data.datasets[3].data = series.POS; // Pleasure
  chart.data.datasets[4].data = series.OPP; // Opponent (negative)

  // Auto-scale Y
  const vals = [
    ...lower, ...upper,
    ...series.NET.filter(v=>v!=null),
    ...series.POS.filter(v=>v!=null),
    ...series.OPP.filter(v=>v!=null)
  ];
  const minY = Math.min(...vals);
  const maxY = Math.max(...vals);
  chart.options.scales.y.min = Math.floor((minY-20)/10)*10;
  chart.options.scales.y.max = Math.ceil((maxY+20)/10)*10;

  chart.update();
}

// ===== Export helpers =====
function toCSVRow(vals) {
  // escape commas/quotes safely
  return vals.map(v => {
    if (v == null) return '';
    const s = String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }).join(',');
}

function saveCSV(){
  if(!lastSeries || !chart || !chart.data || !chart.data.labels) return;
  const labels = chart.data.labels;
  const POS = lastSeries.POS || [];
  const OPP = lastSeries.OPP || [];
  const NET = lastSeries.NET || [];
  const nameMap = lastSeries.nameMap || {};
  const typeMap = lastSeries.typeMap || {};

  let lines = [];
  lines.push('time,pleasure,opponent_plotted,net,stim,type');
  for(let i=0;i<labels.length;i++){
    const t = labels[i] ?? '';
    const pos = (POS[i] != null) ? POS[i].toFixed(4) : '';
    const opp = (OPP[i] != null) ? OPP[i].toFixed(4) : '';
    const net = (NET[i] != null) ? NET[i].toFixed(4) : '';
    const stim = nameMap[t] ?? '';
    const typ = typeMap[t] ?? '';
    lines.push(toCSVRow([t, pos, opp, net, stim, typ]));
  }
  const csvContent = lines.join('\r\n');
  const blob = new Blob([csvContent], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const now = new Date();
  const fn = 'dopeflow-' + now.getFullYear().toString()
    + String(now.getMonth()+1).padStart(2,'0')
    + String(now.getDate()).padStart(2,'0')
    + '-' + String(now.getHours()).padStart(2,'0')
    + String(now.getMinutes()).padStart(2,'0')
    + '.csv';
  a.href = url;
  a.download = fn;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
}

function savePNG(){
  if(!chart) return;
  const url = chart.toBase64Image('image/png', 1.0);
  const a = document.createElement('a');
  const now = new Date();
  const fn = 'dopeflow-' + now.getFullYear().toString()
    + String(now.getMonth()+1).padStart(2,'0')
    + String(now.getDate()).padStart(2,'0')
    + '-' + String(now.getHours()).padStart(2,'0')
    + String(now.getMinutes()).padStart(2,'0')
    + '.png';
  a.href = url;
  a.download = fn;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// Generates the video cards dynamically from the 'videos' array.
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

// ===== Landing interactions =====
document.addEventListener('DOMContentLoaded', () => {
  // Init chart inputs once DOM is ready
  setNow();
  updateChart();

  generateVideoCards();

  const landing = document.getElementById('landing');
  const app = document.getElementById('app');
  const useToolBtn = document.getElementById('useToolBtn');
  const info = document.getElementById('info');
  const moreInfoBtn = document.getElementById('moreInfoBtn');
  const resources = document.getElementById('resources');

  // Mirror any [data-launch] buttons
  document.querySelectorAll('[data-launch]').forEach(btn => {
    btn.addEventListener('click', () => useToolBtn && useToolBtn.click());
  });

  // New listener
  const homeBtn = document.getElementById('homeBtn');
  if (homeBtn) {
    homeBtn.addEventListener('click', goHome);
  }

  if (useToolBtn) {
    useToolBtn.addEventListener('click', () => {
      if (landing) landing.style.display = 'none';
      if (info) info.style.display = 'none';
      if (resources) resources.style.display = 'none';
      if (app) {
        app.classList.remove('hidden');
        app.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  if (moreInfoBtn && info) {
    moreInfoBtn.addEventListener('click', () => {
      info.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
});

// Function showing landing page, hides app
// Function showing landing page, hides app
function goHome() {
  const landing = document.getElementById('landing');
  const info = document.getElementById('info');
  const app = document.getElementById('app');
  const resources = document.getElementById('resources');
  const booksArticles = document.getElementById('books-articles');
  const ourStory = document.getElementById('our-story');

  if (landing) {
    landing.style.display = 'block';
  }
  if (info) {
    info.style.display = 'block';
  }
  if (resources) {
    resources.style.display = 'block';
  }
  if (booksArticles) {
    booksArticles.style.display = 'block';
  }
  if (ourStory) {
    ourStory.style.display = 'block';
  }
  if (app) {
    app.classList.add('hidden');
  }

  // Re-renders content on return
  loadVideoThumbnails();
  loadReads();
}

// Function to extract YouTube video ID from a URL
function getYouTubeVideoId(url) {
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? match[2] : null;
}

// Function to generate and insert video thumbnails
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

// Call the function when the DOM is loaded
document.addEventListener('DOMContentLoaded', loadVideoThumbnails);

// Books 
const booksAndArticles = [
  {
    title: 'Dopamine Nation',
    description: "Core read. Dr. Anna Lembke's take on the pleasure-pain balance and addiction.",
    url: 'https://www.goodreads.com/book/show/55723020-dopamine-nation',
    image: 'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1629679336i/55723020.jpg'
  },
  {
    title: 'Your Brain on Porn',
    description: 'Resource on the neuroscience of porn addiction and recovery by Gary Wilson.',
    url: 'https://www.goodreads.com/book/show/23121356-your-brain-on-porn',
    image: 'https://images-na.ssl-images-amazon.com/images/S/compressed.photo.goodreads.com/books/1409262236i/23121356.jpg'
  },
  {
    title: 'The Social Dilemma',
    description: 'A documentary exploring the dark side of social media and how it affects mental health at a society-wide scale',
    url: 'https://www.thesocialdilemma.com/',
    image: 'https://upload.wikimedia.org/wikipedia/en/2/27/Social_dilemma_xlg.jpg'
  }
];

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

// Update your existing event listener for the 'Launch DopeFlow' button
const landingSections = document.querySelectorAll('#landing, #info, #resources, #books-articles, #our-story');
const app = document.getElementById('app');
const useToolBtn = document.getElementById('useToolBtn');

if (useToolBtn) {
  useToolBtn.addEventListener('click', () => {
    landingSections.forEach(section => {
      if (section) section.style.display = 'none';
    });
    if (app) {
      app.classList.remove('hidden');
      app.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
}

// Call this new function when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  loadVideoThumbnails();
  loadReads();
});




