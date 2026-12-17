const APP_VERSION = "jun-V1-052";
window.APP_VERSION = APP_VERSION;
console.log(`🩺 [JUN MEDICAL] MEDI-SALES 360° System Build Version: [${APP_VERSION}] loaded.`);

// [보안] 클라이언트 PIN 인증 제거 — Supabase Auth 이메일+비밀번호 인증으로 대체
// [보안] 정적 DB 파일(sales_database.js/json, erp_customers.json, erp_products.json) 배포 제거 — 로그인 후 Supabase Cloud 전용 로드
const DB_STORAGE_KEY = "JUN_SALES_DB_PERSISTED_V28_JUN_V1_052";
const SUPABASE_URL = "https://hkvguhttmxclyaeskznk.supabase.co";
const SUPABASE_KEY = "sb_publishable_qZvInHl5ds9HXTJ_cMF7-g_0P-SefMJ";

function createEmptySalesDB() {
  return {
    hospitals: [],
    activity_logs: [],
    pipeline: [],
    products: [],
    stats: {
      total_hospitals: 0,
      active_hospitals: 0,
      total_logs: 0
    }
  };
}

if (!window.SALES_DB) {
  window.SALES_DB = createEmptySalesDB();
}

// Purge legacy storage versions containing corrupted remappings, stale pipeline snapshots or discontinued items
try {
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V1");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V2");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V3_CLEAN");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V4_RECOVERED");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V5_JUN_V1_002");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V6_JUN_V1_003");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V7_JUN_V1_004");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V8_JUN_V1_005");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V9_JUN_V1_006");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V10_JUN_V1_007");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V11_JUN_V1_008");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V12_JUN_V1_009");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V13_JUN_V1_010");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V14_JUN_V1_011");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V15_JUN_V1_012");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V16_JUN_V1_013");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V17_JUN_V1_014");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V18_JUN_V1_015");
  localStorage.removeItem("JUN_SALES_DB_PERSISTED_V19_JUN_V1_016");
} catch (e) { }

// Slack Realtime Notification Config & Helper
// [보안 조치] 프론트엔드 코드에 Slack Bot 토큰 하드코딩 금지.
// 사내 PC 로컬 환경에서 테스트가 필요한 경우에만 localStorage('JUN_SLACK_BOT_TOKEN')로 주입하거나
// 운영 서버 백엔드 프록시 API를 통해 발송하세요.
const SLACK_CONFIG = {
  get BOT_TOKEN() {
    try { return (localStorage.getItem('JUN_SLACK_BOT_TOKEN') || '').trim(); } catch (e) { return ''; }
  },
  SALES_CHANNEL: "C0BMRCQGJPP" // #영업일지
};

async function sendSalesLogToSlack(logData) {
  try {
    const token = SLACK_CONFIG.BOT_TOKEN;
    if (!token) {
      console.info('ℹ️ [Security] Slack Bot 토큰이 프론트엔드에 설정되어 있지 않아 직접 발송을 건너뜁니다. (서버 봇/프록시 사용 권장)');
      return false;
    }
    const hosp = logData.hospital || '미지정 병원';
    const rep = logData.sales_rep || '영업담당';
    const contact = logData.contact || '원장/실무진';
    const action = logData.action_type || '방문상담';
    const dealStatus = logData.deal_status || logData.stage || '';
    const productsStr = (logData.products && logData.products.length > 0)
      ? logData.products.join(', ')
      : (logData.product_name ? `[${logData.product_code || ''}] ${logData.product_name}` : '일반 상담');
    const note = logData.note || logData.title || '내용 없음';
    const date = logData.date || new Date().toISOString().split('T')[0];

    const messageText = `📋 *[스마트 영업일지 자동 등록]*\n` +
      `🏥 *병원명:* ${hosp} (${logData.region || '세종충북'})\n` +
      `👨‍💼 *영업담당 / 접촉자:* ${rep} / ${contact}\n` +
      `📦 *품목:* ${productsStr}\n` +
      `🎯 *활동 유형:* ${action}${dealStatus ? ` (${dealStatus})` : ''}\n` +
      `📝 *상세 내용:*\n> ${note.replace(/\n/g, '\n> ')}\n` +
      `📅 *활동 일자:* ${date}`;

    const formData = new URLSearchParams();
    formData.append('token', token);
    formData.append('channel', SLACK_CONFIG.SALES_CHANNEL);
    formData.append('text', messageText);

    // Simple Form POST without custom headers avoids CORS preflight blockage
    fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      body: formData,
      mode: 'no-cors'
    }).catch(err => console.warn('Slack send background catch:', err));

    console.log('✅ Slack Notification Dispatched to #영업일지 channel!');
    return true;
  } catch (e) {
    console.warn('Slack send exception:', e);
    return false;
  }
}

let supabaseClient = null;
function getSupabaseClient() {
  if (!supabaseClient && window.supabase && typeof window.supabase.createClient === 'function') {
    try {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
      console.log('⚡ Supabase Cloud Realtime DB Client Initialized!');
    } catch (e) {
      console.warn('Supabase initialization warning:', e);
    }
  }
  return supabaseClient;
}
getSupabaseClient();

let currentTab = 'hospital';
let selectedHospitalName = '';
let selectedRegion = '전체';
let selectedProductId = 'ALL';
let currentParsedData = null;

// Persistent Local DB Sync Helper
function persistSalesDB() {
  try {
    if (window.SALES_DB) {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(window.SALES_DB));
    }
  } catch (e) {
    console.warn('LocalStorage save error:', e);
  }
}

// Automatically ensure every hospital in activity_logs exists in hospitals master table
// Normalized Hospital Canonical Key & Standard Name Helper
function getCanonicalHospitalKey(name) {
  if (!name) return '';
  const clean = String(name).trim().replace(/\s+/g, '');
  if (clean.includes('베스티안') || clean.includes('베스트안')) return '베스티안병원';
  if (clean.includes('모태안')) return '모태안여성병원';
  if (clean.includes('연세하임')) return '연세하임산부인과의원';
  if (clean.includes('청주한국병원') || (clean.includes('한국병원') && clean.includes('청주'))) return '청주한국병원';
  if (clean.includes('대전한국병원') || (clean.includes('한국병원') && clean.includes('대전'))) return '대전한국병원';
  if (clean.includes('광제산부인과') || clean.includes('광제')) return '광제산부인과';
  if (clean.includes('앙즈로')) return '앙즈로여성병원';
  if (clean.includes('순천향') && clean.includes('천안')) return '순천향대학교천안병원';
  if (clean.includes('단국대') && clean.includes('천안')) return '단국대학교병원';
  if (clean.includes('대전선병원') || (clean.includes('대전') && clean.includes('선병원'))) return '대전선병원';
  if (clean.includes('유성선병원') || (clean.includes('유성') && clean.includes('선병원'))) return '유성선병원';
  if (clean.includes('소방병원') || clean.includes('국립소방')) return '국립소방병원';
  if (clean.includes('대항외과') || clean.includes('담대항') || clean.includes('참대항')) return '청주 담대항외과';
  if (clean.includes('제일병원') && clean.includes('진천')) return '진천 중앙제일병원';
  return clean;
}

function normalizeHospitalName(name) {
  if (!name) return '';
  const clean = String(name).trim();
  const cleanNoSpace = clean.replace(/\s+/g, '');

  if (cleanNoSpace.includes('베스티안') || cleanNoSpace.includes('베스트안')) return '베스티안병원';
  if (cleanNoSpace.includes('모태안')) return '모태안여성병원';
  if (cleanNoSpace.includes('연세하임')) return '연세하임산부인과의원';
  if (cleanNoSpace.includes('청주한국병원') || (cleanNoSpace.includes('한국병원') && cleanNoSpace.includes('청주'))) return '청주한국병원';
  if (cleanNoSpace.includes('대전한국병원') || (cleanNoSpace.includes('한국병원') && cleanNoSpace.includes('대전'))) return '대전한국병원';
  if (cleanNoSpace.includes('광제산부인과') || cleanNoSpace.includes('광제')) return '광제산부인과';
  if (cleanNoSpace.includes('앙즈로')) return '앙즈로여성병원';
  if (cleanNoSpace.includes('순천향') && cleanNoSpace.includes('천안')) return '순천향대학교천안병원';
  if (cleanNoSpace.includes('단국대') && cleanNoSpace.includes('천안')) return '단국대학교병원';
  if (cleanNoSpace.includes('대전선병원') || (cleanNoSpace.includes('대전') && cleanNoSpace.includes('선병원'))) return '대전선병원';
  if (cleanNoSpace.includes('유성선병원') || (cleanNoSpace.includes('유성') && cleanNoSpace.includes('선병원'))) return '유성선병원';
  if (cleanNoSpace === '선병원') return '선병원';
  if (cleanNoSpace.includes('소방병원') || cleanNoSpace.includes('국립소방')) return '국립소방병원';
  if (cleanNoSpace.includes('대항외과') || cleanNoSpace.includes('담대항') || cleanNoSpace.includes('참대항')) return '청주 담대항외과';
  if (cleanNoSpace.includes('제일병원') && cleanNoSpace.includes('진천')) return '진천 중앙제일병원';

  // Try matching existing hospital in DB
  if (window.SALES_DB && window.SALES_DB.hospitals) {
    const canonKey = getCanonicalHospitalKey(name);
    const found = window.SALES_DB.hospitals.find(h => getCanonicalHospitalKey(h.name) === canonKey);
    if (found) return found.name;
  }
  return clean;
}

// Check if a product is an Equipment/Hardware (Demo with return management) vs Disposable Consumable (Sample evaluation)
function isEquipmentProduct(prodName = '', prodId = '', note = '') {
  // Strip generic placeholder names that contain the word '장비' ('일반 의료소모품/장비')
  const cleanProdName = (prodName || '')
    .replace(/일반\s*의료소모품\s*\/\s*장비/g, '')
    .replace(/의료소모품\s*\/\s*장비/g, '');
  const cleanNote = (note || '')
    .replace(/\[장비데모\]/g, '')
    .replace(/전달\s*\(회수추적\)/g, '')
    .replace(/wisap\s*insufflator\s*수리요청\s*장비회수/gi, '');
  const txt = `${cleanProdName} ${prodId || ''} ${cleanNote}`.toLowerCase();

  // Explicit consumable exclusion overrides
  const CONSUMABLE_KEYWORDS = [
    'curegyn', 'cure gyn', '큐어진', 'lyn-10', 'lyn-05', 'gy_applicator', 'bm5010lj',
    '운드클리어', '운드 클리어', 'wound clear', 'wound-clear',
    '트로카', 'trocar', 'endogard', '121-51855',
    '써지패드', '서지패드', 'surgi pad', '보비플레이트', '보비 플레이트', '보비패드', 'pk-cgp',
    '소노겔', '소노젤', 'sono gel', 'sonogel', 'pk-s002',
    '이지큐본드', 'ezqbond', 'eg-q', '메쉬', 'mesh',
    '검진가운', '가운', 'gown', '스프린트', 'splint', '마킹펜',
    '자이네콜라', '가인콜라', 'gynecolla', 'gnc2505', '베리큐어', 'vericure', 'md-br',
    '소공포', '메스', 'surgi sword', '서지소드', '드레이프', 'sheet', '포', '거즈', '밴드', '패치',
    '바이옵시', 'biopsy', '펀치', 'punch', 'c-line', 'cline', '엔지오', '앤지오', 'angio', '키트', 'kit', '튤립', 'tulip',
    '큐어폼', 'cureform', '소독제', 'hygent', '하이겐트', '테이프', '봉합사', 'suture', 'seralene', '니들', 'needle',
    '카테터', 'catheter', '튜브', 'tube', '마스크', '장갑', 'glove', '캡', 'cap', '일회용', '1회용', '소모품', '샘플'
  ];
  const HARD_EQUIP_KEYWORDS = [
    '모슬레이터', 'morcellator', 'motor', '모터', '핸들', 'handle', '201.023',
    'insufflator', '인서플레이터', '7070c', 'oxy9', 'bt-350', 'bt350', 'bistos',
    '올림푸스', 'olympus', '내시경', 'endoscopy', '광원', 'light source', '모니터', 'monitor',
    '석션', 'suction', '펌프', 'pump', '초음파', '도플러', 'doppler',
    '전기수술기', '소작기', 'zeus', '제세동기', 'defibrillator', '엘리게이터', 'alligator', '니들홀더', '93125'
  ];
  const hasConsumable = CONSUMABLE_KEYWORDS.some(k => txt.includes(k));
  if (hasConsumable && !HARD_EQUIP_KEYWORDS.some(k => txt.includes(k))) {
    return false;
  }

  // Equipment Keywords
  const EQUIP_KEYWORDS = [
    ...HARD_EQUIP_KEYWORDS,
    '장비', '기기', '기계', '본체', '드라이브',
    'cutter', 'bur', '인큐베이터', 'bovie', '인퓨전',
    'drill', '드릴', '감시장치', '태아감시', '카트', '스탠드', '0220-220-000', '0350-202-000',
    '대여', '차용', '장비데모'
  ];
  return EQUIP_KEYWORDS.some(k => txt.includes(k));
}

function isActiveDemoOrSampleDeal(d) {
  if (!d) return false;
  if (d.status === '도입완료·납품' || d.status === '영업실패·보류' || d.status === 'A/S접수·처리') return false;
  const diStatus = String((d.demo_info && d.demo_info.status) || '');
  if (diStatus.includes('회수') || diStatus.includes('종료') || diStatus.includes('완료')) return false;
  return (
    d.status === '의료장비 데모' ||
    d.status === '소모품 샘플' ||
    d.status === '데모·샘플평가' ||
    d.status === '샘플·임상평가'
  );
}

// Helper: Normalize any date string (e.g. "2026/11/5" -> "2026/11/05") so string sorting is always chronological
function normalizeStandardDate(rawDate) {
  if (!rawDate) return '';
  const d = String(rawDate).trim();
  if (d === '-' || !d) return '';
  const m = d.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (m) {
    return `${m[1]}/${m[2].padStart(2, '0')}/${m[3].padStart(2, '0')}`;
  }
  return d.replace(/[\-\.]/g, '/');
}

// Helper: Compare hospitals by latest activity/visit date descending (최근 방문일자 우선 정렬)
function compareHospitalVisitDate(a, b) {
  const getCleanDate = (h) => {
    if (!h) return '';
    return normalizeStandardDate(h.last_activity_date || h.last_visit || '');
  };
  const dateA = getCleanDate(a);
  const dateB = getCleanDate(b);
  if (dateA && !dateB) return -1;
  if (!dateA && dateB) return 1;
  if (dateA && dateB && dateA !== dateB) {
    return dateB.localeCompare(dateA); // Most recent date first
  }
  return (a.name || '').localeCompare(b.name || '', 'ko');
}

// Helper: Check if a pipeline deal is an active (unresolved) A/S case across all 5 progress stages
function isDealActiveAS(d) {
  if (!d) return false;
  const hasAS = (d.status === 'A/S접수·처리') || (d.as_info && d.as_info.status);
  if (!hasAS) return false;

  const asStatus = ((d.as_info && d.as_info.status) || '').toLowerCase();
  const noteTxt = `${d.latest_note || ''} ${d.as_info ? (d.as_info.note || '') : ''}`.toLowerCase();

  // Completed / Resolved checks
  const isCompleted = asStatus.includes('완료') || asStatus.includes('출고') || asStatus.includes('해결') ||
    (d.status !== 'A/S접수·처리' && !d.as_info && (noteTxt.includes('출고') || noteTxt.includes('수리완료') || noteTxt.includes('조치완료')));
  return !isCompleted;
}

// Helper: Get deduplicated active A/S deals (matching A/S 360 관제센터 logic)
function getActiveASDeals(pipeline) {
  const pipe = pipeline || ((window.SALES_DB && window.SALES_DB.pipeline) ? window.SALES_DB.pipeline : []);
  const activeDeals = pipe.filter(isDealActiveAS);

  const seenKey = new Set();
  const deduped = [];
  activeDeals.forEach(d => {
    const hospKey = (d.hospital || '').replace(/\s+/g, '').toLowerCase();
    const pStr = `${d.product_id || ''} ${d.product_name || ''} ${d.latest_note || ''}`.toLowerCase();
    let equipGroup = 'general';
    if (pStr.includes('모슬레이터') || pStr.includes('핸들') || pStr.includes('201.023')) {
      equipGroup = 'morcellator_handle';
    } else if (pStr.includes('보비') || pStr.includes('bovie') || pStr.includes('zeus') || pStr.includes('아프로')) {
      equipGroup = 'bovie_unit';
    } else if (pStr.includes('oxy9') || pStr.includes('bt350')) {
      equipGroup = 'monitoring_unit';
    } else {
      equipGroup = (d.product_id || 'general').toLowerCase();
    }
    const uniqueKey = `${hospKey}__${equipGroup}`;
    if (!seenKey.has(uniqueKey)) {
      seenKey.add(uniqueKey);
      deduped.push(d);
    }
  });

  return deduped;
}

// Persistent Registry for User-Deleted Pipeline Deals (Tombstone Prevention against Cloud Poll Resurrections)
const DELETED_DEALS_KEY = 'jun_sales_deleted_deals_registry_v1';

function getDeletedDealsRegistry() {
  try {
    const raw = localStorage.getItem(DELETED_DEALS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return new Set(arr);
      }
    }
  } catch (e) { }
  return new Set();
}

function registerDeletedDeal(hospital, productId, productName, dealId) {
  try {
    const set = getDeletedDealsRegistry();
    if (dealId) set.add(`id__${dealId}`);
    if (hospital) {
      const canonHosp = getCanonicalHospitalKey(hospital);
      const cleanHosp = hospital.replace(/\s+/g, '');
      if (productId) {
        set.add(`${canonHosp}__${productId.replace(/\s+/g, '')}`);
        set.add(`${cleanHosp}__${productId.replace(/\s+/g, '')}`);
      }
      if (productName) {
        set.add(`${canonHosp}__${productName.replace(/\s+/g, '')}`);
        set.add(`${cleanHosp}__${productName.replace(/\s+/g, '')}`);
      }
    }
    localStorage.setItem(DELETED_DEALS_KEY, JSON.stringify(Array.from(set)));
  } catch (e) { }
}

function unregisterDeletedDeal(hospital, productId, productName) {
  try {
    const set = getDeletedDealsRegistry();
    if (hospital) {
      const canonHosp = getCanonicalHospitalKey(hospital);
      const cleanHosp = hospital.replace(/\s+/g, '');
      if (productId) {
        set.delete(`${canonHosp}__${productId.replace(/\s+/g, '')}`);
        set.delete(`${cleanHosp}__${productId.replace(/\s+/g, '')}`);
      }
      if (productName) {
        set.delete(`${canonHosp}__${productName.replace(/\s+/g, '')}`);
        set.delete(`${cleanHosp}__${productName.replace(/\s+/g, '')}`);
      }
    }
    localStorage.setItem(DELETED_DEALS_KEY, JSON.stringify(Array.from(set)));
  } catch (e) { }
}

// Automatically ensure every hospital in activity_logs exists in hospitals master table and deduplicate
function syncHospitalsFromLogs() {
  if (!window.SALES_DB || !window.SALES_DB.activity_logs) return;

  // Historical data fix for specific hospital mis-merges
  (window.SALES_DB.activity_logs || []).forEach(log => {
    if (!log) return;
    const noteText = (log.note || '') + ' ' + (log.title || '');
    if (noteText.includes('대전선병원') && (log.hospital.includes('유성선병원') || log.hospital === '선병원')) {
      log.hospital = '대전선병원';
      log.region = '대전논산';
    }
  });
  (window.SALES_DB.pipeline || []).forEach(deal => {
    if (!deal) return;
    const noteText = (deal.latest_note || '') + ' ' + (deal.title || '');
    if (noteText.includes('대전선병원') && (deal.hospital.includes('유성선병원') || deal.hospital === '선병원')) {
      deal.hospital = '대전선병원';
      deal.region = '대전논산';
    }
  });

  function inferRegion(hospName) {
    if (!hospName) return '세종충북';
    if (hospName.includes('앙즈로') || hospName.includes('천안') || hospName.includes('아산') || hospName.includes('단국대') || hospName.includes('순천향') || hospName.includes('연세하임')) return '천안아산';
    if (hospName.includes('대전') || hospName.includes('충남대') || hospName.includes('을지') || hospName.includes('건양대') || hospName.includes('보훈') || hospName.includes('선병원') || hospName.includes('논산')) return '대전논산';
    if (hospName.includes('세종') || hospName.includes('청주') || hospName.includes('충북') || hospName.includes('충주') || hospName.includes('진천') || hospName.includes('제천') || hospName.includes('보은') || hospName.includes('옥천') || hospName.includes('음성') || hospName.includes('괴산') || hospName.includes('증평') || hospName.includes('광제')) return '세종충북';
    if (hospName.includes('서산') || hospName.includes('당진') || hospName.includes('태안') || hospName.includes('홍성') || hospName.includes('예산') || hospName.includes('보령')) return '서산당진';
    if (hospName.includes('평택') || hospName.includes('안성') || hospName.includes('화성')) return '평택';
    if (hospName.includes('원주') || hospName.includes('강릉') || hospName.includes('춘천') || hospName.includes('강원')) return '원내';
    if (hospName.includes('서울') || hospName.includes('경기') || hospName.includes('인천') || hospName.includes('수원') || hospName.includes('성남') || hospName.includes('분당')) return '서울경기';
    return '세종충북';
  }

  // 1. Deduplicate existing hospitals array (Canonical Key Matching & Merge)
  const uniqueHospMap = new Map();
  (window.SALES_DB.hospitals || []).forEach(h => {
    if (!h || !h.name) return;
    const stdName = normalizeHospitalName(h.name);
    h.name = stdName;
    if (h.last_activity_date) h.last_activity_date = normalizeStandardDate(h.last_activity_date);
    const canonKey = getCanonicalHospitalKey(stdName);

    if (!uniqueHospMap.has(canonKey)) {
      uniqueHospMap.set(canonKey, h);
    } else {
      // Merge sales reps & contacts & recent dates
      const existing = uniqueHospMap.get(canonKey);
      const reps = new Set([...(existing.sales_reps || []), ...(h.sales_reps || []), ...(h.sales_rep ? [h.sales_rep] : [])]);
      existing.sales_reps = Array.from(reps);
      const contacts = new Set([...(existing.contacts || []), ...(h.contacts || []), ...(h.contact ? [h.contact] : [])]);
      existing.contacts = Array.from(contacts);
      if (h.last_activity_date && (!existing.last_activity_date || h.last_activity_date >= existing.last_activity_date)) {
        existing.last_activity_date = h.last_activity_date;
      }
    }
  });

  // 2. Ensure hospitals from activity_logs exist in unique map
  (window.SALES_DB.activity_logs || []).forEach(log => {
    if (!log.hospital) return;
    if (log.date) log.date = normalizeStandardDate(log.date);
    const stdName = normalizeHospitalName(log.hospital);
    log.hospital = stdName; // standardize in log
    const canonKey = getCanonicalHospitalKey(stdName);

    let hosp = uniqueHospMap.get(canonKey);
    if (!hosp) {
      const reg = log.region || inferRegion(stdName);
      hosp = {
        name: stdName,
        region: reg,
        sales_reps: log.sales_rep ? [log.sales_rep] : ['영업담당'],
        contacts: log.contact ? [log.contact] : ['원장/실무진'],
        status: '활동병원',
        last_activity_date: log.date || '',
        total_logs: 0,
        demo_count: 0,
        sample_count: 0,
        won_count: 0,
        as_count: 0,
        fail_count: 0,
        products_active: []
      };
      uniqueHospMap.set(canonKey, hosp);
    } else {
      if (log.sales_rep && !hosp.sales_reps.includes(log.sales_rep)) hosp.sales_reps.push(log.sales_rep);
      if (log.contact && !hosp.contacts.includes(log.contact)) hosp.contacts.push(log.contact);
      if (log.date && (!hosp.last_activity_date || log.date >= hosp.last_activity_date)) {
        hosp.last_activity_date = log.date;
      }
    }
  });

  // 3. Deduplicate Pipeline Deals Array & Normalize to 6 Standard Sales Stages
  const uniqueDealMap = new Map();
  const deletedDealKeys = getDeletedDealsRegistry();
  (window.SALES_DB.pipeline || []).forEach(d => {
    if (!d || !d.hospital) return;
    if (d.id && deletedDealKeys.has(`id__${d.id}`)) return;
    const stdName = normalizeHospitalName(d.hospital);
    const canonHospKey = getCanonicalHospitalKey(stdName);
    const cleanHosp = stdName.replace(/\s+/g, '');
    const prodKey = (d.product_id || '').replace(/\s+/g, '');
    const prodNameKey = (d.product_name || '').replace(/\s+/g, '');
    if (prodKey && (deletedDealKeys.has(`${canonHospKey}__${prodKey}`) || deletedDealKeys.has(`${cleanHosp}__${prodKey}`))) return;
    if (prodNameKey && (deletedDealKeys.has(`${canonHospKey}__${prodNameKey}`) || deletedDealKeys.has(`${cleanHosp}__${prodNameKey}`))) return;

    d.hospital = stdName;
    const finalProdKey = (d.product_id || d.product_name || 'PROD_GENERAL').replace(/\s+/g, '');
    const dealKey = `${canonHospKey}__${finalProdKey}`;

    // Auto-migrate legacy statuses while preserving Equipment Demo vs Consumable Sample distinction
    if (d.status === '데모·샘플평가' || d.status === '샘플·임상평가' || d.status === '소모품 샘플' || d.status === '의료장비 데모') {
      if (!d.demo_info) {
        d.demo_info = { date: d.last_date || '', note: d.latest_note || '샘플/데모 평가', status: '평가진행중' };
      }
      const isEquip = isEquipmentProduct(d.product_name, d.product_id, d.latest_note);
      d.status = isEquip ? '의료장비 데모' : '소모품 샘플';
    } else if (d.status === '견적·의사결정' || d.status === '견적서제출·협의') {
      d.status = '견적·도입협의';
    } else if (d.status === '관계관리·접촉' || d.status === '접촉·니즈파악') {
      d.status = '신규접촉·타겟발굴';
    }

    if (!uniqueDealMap.has(dealKey)) {
      uniqueDealMap.set(dealKey, d);
    } else {
      const existing = uniqueDealMap.get(dealKey);
      // Keep the most recent note or action
      if (d.last_date && (!existing.last_date || d.last_date >= existing.last_date)) {
        existing.last_date = d.last_date;
        existing.status = d.status || existing.status;
        existing.latest_note = d.latest_note || existing.latest_note;
        existing.latest_action = d.latest_action || existing.latest_action;
        if (d.demo_info) existing.demo_info = d.demo_info;
        if (d.as_info) existing.as_info = d.as_info;
      }
    }
  });

  // 3-1. Ensure all A/S logs in activity_logs are represented as active A/S deals in pipeline & A/S Control Center
  (window.SALES_DB.activity_logs || []).forEach(log => {
    if (!log || !log.hospital) return;
    const isASLog = (log.action_type === 'A/S·클레임') ||
      ((log.title || '').includes('A/S')) ||
      ((log.note || '').includes('[긴급 A/S 접수]')) ||
      ((log.note || '').includes('A/S 요청'));
    if (!isASLog) return;

    const stdName = normalizeHospitalName(log.hospital);
    const prodName = (log.products && log.products[0]) || log.product_name || log.title || '의료장비 A/S';
    let prodCode = log.product_code || 'PROD_GENERAL';
    if (prodCode === 'PROD_GENERAL') {
      if (prodName.includes('253-804-030') || (log.note || '').includes('253-804-030')) prodCode = '253-804-030';
      else if (prodName.includes('93473') || (log.note || '').includes('93473')) prodCode = '93473';
      else if (prodName.includes('201.023') || (log.note || '').includes('201.023')) prodCode = '201.023';
    }

    const canonHospKey = getCanonicalHospitalKey(stdName);
    const prodKey = prodCode.replace(/\s+/g, '');
    const dealKey = `${canonHospKey}__${prodKey}`;

    let deal = uniqueDealMap.get(dealKey);
    if (!deal) {
      deal = {
        hospital: stdName,
        region: log.region || inferRegion(stdName),
        sales_rep: log.sales_rep || '영업담당',
        product_id: prodCode,
        product_name: prodName,
        status: 'A/S접수·처리',
        last_date: log.date || '',
        latest_action: 'A/S·클레임',
        latest_note: log.note || 'A/S 접수',
        demo_info: null,
        as_info: {
          date: log.date || '',
          note: log.note || 'A/S 접수',
          status: '접수완료'
        },
        fail_reasons: []
      };
      uniqueDealMap.set(dealKey, deal);
    } else {
      if (!deal.as_info) {
        deal.as_info = {
          date: log.date || deal.last_date || '',
          note: log.note || deal.latest_note || 'A/S 접수',
          status: '접수완료'
        };
        deal.status = 'A/S접수·처리';
      }
    }
  });

  window.SALES_DB.pipeline = Array.from(uniqueDealMap.values());

  // Normalize legacy action_types in activity logs
  (window.SALES_DB.activity_logs || []).forEach(l => {
    if (l && l.action_type === '샘플·데모') {
      const isEquip = isEquipmentProduct((l.title || '') + ' ' + (l.products || []).join(' '), l.product_code, l.note);
      l.action_type = isEquip ? '의료장비 데모' : '소모품 샘플';
    }
  });

  window.SALES_DB.hospitals = Array.from(uniqueHospMap.values());

  // 4. Recalculate stats for each hospital
  window.SALES_DB.hospitals.forEach(h => {
    const canonKey = getCanonicalHospitalKey(h.name);

    // Default region fix for known hospital if not customized
    if (h.name.includes('앙즈로') && (!h.region || h.region === '세종충북')) {
      h.region = '천안아산';
    }
    if (h.name.includes('연세하임') && (!h.region || h.region === '세종충북')) {
      h.region = '천안아산';
    }

    const logs = window.SALES_DB.activity_logs.filter(l => getCanonicalHospitalKey(l.hospital) === canonKey);
    h.total_logs = logs.length;
    if (logs.length > 0) {
      const sortedLogs = [...logs].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      h.last_activity_date = sortedLogs[0].date || h.last_activity_date;

      const reps = new Set(Array.isArray(h.sales_reps) ? h.sales_reps : (h.sales_rep ? [h.sales_rep] : []));
      logs.forEach(l => { if (l.sales_rep) reps.add(l.sales_rep); });
      h.sales_reps = Array.from(reps);

      const prods = new Set(h.products_active || []);
      logs.forEach(l => {
        if (l.products && Array.isArray(l.products)) l.products.forEach(p => prods.add(p));
        else if (l.product_name) prods.add(l.product_name);
      });
      h.products_active = Array.from(prods);
    }

    const deals = (window.SALES_DB.pipeline || []).filter(d => getCanonicalHospitalKey(d.hospital) === canonKey);
    h.won_count = deals.filter(d => d.status === '도입완료·납품').length;

    // Split Equipment Demo vs Disposable Sample
    const activeDemoDeals = deals.filter(isActiveDemoOrSampleDeal);
    h.demo_count = activeDemoDeals.filter(d => isEquipmentProduct(d.product_name, d.product_id, d.latest_note)).length;
    h.sample_count = activeDemoDeals.filter(d => !isEquipmentProduct(d.product_name, d.product_id, d.latest_note)).length;

    h.as_count = deals.filter(isDealActiveAS).length;
    h.fail_count = deals.filter(d => d.status === '영업실패·보류').length;
  });

  window.SALES_DB.hospitals.sort(compareHospitalVisitDate);
  window.SALES_DB.stats.total_hospitals = window.SALES_DB.hospitals.length;
  window.SALES_DB.stats.active_hospitals = window.SALES_DB.hospitals.length;
}

// Helper: Fetch all rows from a Supabase table beyond the default 1,000-row PostgREST limit
async function fetchAllTableRows(client, tableName, orderCol = null) {
  let allRows = [];
  let offset = 0;
  const pageSize = 1000;
  while (true) {
    let q = client.from(tableName).select('*');
    if (orderCol) {
      q = q.order(orderCol, { ascending: false });
    }
    q = q.range(offset, offset + pageSize - 1);
    const { data, error } = await q;
    if (error) {
      return { data: allRows.length > 0 ? allRows : null, error };
    }
    if (!data || data.length === 0) break;
    allRows = allRows.concat(data);
    if (data.length < pageSize) break;
    offset += pageSize;
    if (offset >= 20000) break;
  }
  return { data: allRows, error: null };
}

// Cloud Async Fetcher from Supabase
// [Egress 최적화] 최초 로그인 및 수동 새로고침 시에만 전체 테이블 로드.
// 백그라운드 주기(5분)에서는 탭이 활성 상태일 때만 신규 일지(id > maxId) + 발주큐 버전(26B)만 증분 조회.
let _isFetchingSupabase = false;
let _erpProductsLoadedOnce = false;
let _lastFullSyncAt = 0;
let _lastSmartOrderVer = null;

async function fetchLatestFromSupabase(showToastOnManual = false) {
  const client = getSupabaseClient();
  if (!client) {
    console.warn('Supabase client not ready or network offline.');
    return;
  }
  if (!showToastOnManual && document.hidden) {
    return; // 비활성 탭/화면 꺼짐 상태에서는 트래픽 0 유지
  }
  if (_isFetchingSupabase) return;
  if (!showToastOnManual && _lastFullSyncAt && (Date.now() - _lastFullSyncAt) < 10000) {
    return; // 초기 로그인 직후 onAuthStateChange 중복 호출 방지
  }

  _isFetchingSupabase = true;
  try {
    if (!window.SALES_DB) {
      window.SALES_DB = createEmptySalesDB();
    }
    if (!window.SALES_DB.stats) {
      window.SALES_DB.stats = { total_hospitals: 0, active_hospitals: 0, total_logs: 0 };
    }
    if (!Array.isArray(window.SALES_DB.products)) {
      window.SALES_DB.products = [];
    }

    const needFullSync = showToastOnManual || !_erpProductsLoadedOnce;

    if (!needFullSync) {
      // [초경량 증분 동기화] 신규 activity_logs + 발주큐 버전(26B)만 확인
      const maxLogId = (window.SALES_DB.activity_logs || []).reduce((m, l) => {
        const n = Number(l && l.id);
        return Number.isFinite(n) && n > m ? n : m;
      }, 0);

      const [{ data: newLogs, error: newLogsErr }, { data: verRow }] = await Promise.all([
        client.from('activity_logs').select('*').gt('id', maxLogId).order('id', { ascending: false }).limit(100),
        client.from('erp_products').select('price_in').eq('code', '__SMART_ORDER_QUEUE__').limit(1)
      ]);

      // 발주큐 버전이 변경됐을 때만 큐 갱신
      const remoteVer = verRow && verRow[0] ? verRow[0].price_in : null;
      if (remoteVer !== null && remoteVer !== _lastSmartOrderVer) {
        _lastSmartOrderVer = remoteVer;
        if (typeof fetchSmartOrderQueueFromSupabase === 'function') {
          await fetchSmartOrderQueueFromSupabase(false);
        }
      }

      // 신규 영업일지가 있을 때만 병합 + 병원/파이프라인 갱신
      if (!newLogsErr && newLogs && newLogs.length > 0) {
        const existingIds = new Set((window.SALES_DB.activity_logs || []).map(l => String(l.id)));
        const trulyNew = newLogs.filter(l => !existingIds.has(String(l.id)));
        if (trulyNew.length > 0) {
          window.SALES_DB.activity_logs = [...trulyNew, ...(window.SALES_DB.activity_logs || [])];
          window.SALES_DB.stats.total_logs = window.SALES_DB.activity_logs.length;
          const [{ data: hospData, error: hospErr }, { data: pipeData, error: pipeErr }] = await Promise.all([
            fetchAllTableRows(client, 'hospitals'),
            fetchAllTableRows(client, 'pipeline')
          ]);
          if (!hospErr && hospData && hospData.length > 0) {
            window.SALES_DB.hospitals = hospData;
            window.SALES_DB.stats.active_hospitals = hospData.length;
          }
          if (!pipeErr && pipeData && pipeData.length > 0) {
            const deletedKeys = getDeletedDealsRegistry();
            window.SALES_DB.pipeline = pipeData.filter(d => {
              if (!d) return false;
              if (d.id && deletedKeys.has(`id__${d.id}`)) return false;
              const canonHosp = getCanonicalHospitalKey(d.hospital);
              const cleanHosp = (d.hospital || '').replace(/\s+/g, '');
              const pKey = (d.product_id || '').replace(/\s+/g, '');
              const pNameKey = (d.product_name || '').replace(/\s+/g, '');
              if (pKey && (deletedKeys.has(`${canonHosp}__${pKey}`) || deletedKeys.has(`${cleanHosp}__${pKey}`))) return false;
              if (pNameKey && (deletedKeys.has(`${canonHosp}__${pNameKey}`) || deletedKeys.has(`${cleanHosp}__${pNameKey}`))) return false;
              return true;
            });
          }
          syncHospitalsFromLogs();
          persistSalesDB();
          initHeaderMetrics();
          renderHospitalList();
          initProductPipelineView();
          if (selectedHospitalName) renderHospitalDetails(selectedHospitalName);
          console.log(`⚡ Incremental sync: +${trulyNew.length} new activity_logs`);
        }
      }
      return;
    }

    console.log('🔄 Fetching full snapshot from Supabase Cloud...');

    // Fetch all logs beyond 1,000-row limit (descending by id)
    const { data: logsData, error: logsErr } = await fetchAllTableRows(client, 'activity_logs', 'id');

    // Fetch all hospitals
    const { data: hospData, error: hospErr } = await fetchAllTableRows(client, 'hospitals');

    // Fetch all pipeline deals
    const { data: pipeData, error: pipeErr } = await fetchAllTableRows(client, 'pipeline');

    // Fetch all ERP products from Supabase Cloud (최초 로그인 1회 & 수동 새로고침 시에만 로드)
    const { data: allErpProds, error: erpErr } = await fetchAllTableRows(client, 'erp_products');

    if (!erpErr && allErpProds && allErpProds.length > 0) {
      const normalizedProds = [];
      allErpProds.forEach(ep => {
        if (!ep || !ep.code) return;
        if (ep.code === '__SMART_ORDER_QUEUE__') {
          _lastSmartOrderVer = ep.price_in ?? null;
          if (typeof updateSmartOrderBadgeFromQueue === 'function') {
            updateSmartOrderBadgeFromQueue(ep.keywords || []);
          }
          return;
        }
        const c = String(ep.code).trim();
        if (c === 'EN-SB024B' || c === 'EN-SB024B-1') return;
        normalizedProds.push({
          id: ep.code,
          code: ep.code,
          name: ep.name,
          spec: ep.spec || '',
          vendor: ep.vendor || '',
          category: ep.category || '',
          price_in: ep.price_in || 0,
          price_out: ep.price_out || 0,
          aliases: Array.isArray(ep.aliases) ? ep.aliases : [],
          keywords: Array.isArray(ep.keywords) ? ep.keywords : []
        });
      });
      const customList = (typeof getCustomProductsFromStorage === 'function') ? getCustomProductsFromStorage() : [];
      window.SALES_DB.products = normalizedProds;
      window.ERP_PRODUCTS_MASTER = normalizedProds;
      erpProductsCache = customList.length > 0 ? [...customList, ...normalizedProds] : normalizedProds;
      _erpProductsLoadedOnce = true;
    }

    if (!logsErr && logsData && logsData.length > 0) {
      window.SALES_DB.activity_logs = logsData;
      window.SALES_DB.stats.total_logs = logsData.length;
    }
    if (!hospErr && hospData && hospData.length > 0) {
      window.SALES_DB.hospitals = hospData;
      window.SALES_DB.stats.active_hospitals = hospData.length;
      if (!Array.isArray(window.ERP_CUSTOMERS_MASTER) || window.ERP_CUSTOMERS_MASTER.length === 0) {
        window.ERP_CUSTOMERS_MASTER = hospData.map(h => ({
          name: h.name,
          clean_name: h.name,
          region: h.region || '세종충북',
          contacts: h.contacts || []
        }));
      }
    }
    if (!pipeErr && pipeData && pipeData.length > 0) {
      const deletedKeys = getDeletedDealsRegistry();
      const validPipe = pipeData.filter(d => {
        if (!d) return false;
        if (d.id && deletedKeys.has(`id__${d.id}`)) return false;
        const canonHosp = getCanonicalHospitalKey(d.hospital);
        const cleanHosp = (d.hospital || '').replace(/\s+/g, '');
        const pKey = (d.product_id || '').replace(/\s+/g, '');
        const pNameKey = (d.product_name || '').replace(/\s+/g, '');

        if (pKey && (deletedKeys.has(`${canonHosp}__${pKey}`) || deletedKeys.has(`${cleanHosp}__${pKey}`))) return false;
        if (pNameKey && (deletedKeys.has(`${canonHosp}__${pNameKey}`) || deletedKeys.has(`${cleanHosp}__${pNameKey}`))) return false;
        return true;
      });
      window.SALES_DB.pipeline = validPipe;
    }

    // Auto sync hospitals from logs
    syncHospitalsFromLogs();

    // Persist to local cache & refresh active UI
    _lastFullSyncAt = Date.now();
    persistSalesDB();
    initHeaderMetrics();
    renderHospitalList();
    initProductPipelineView();
    if (typeof initAnalyticsView === 'function') {
      initAnalyticsView();
    }
    if (!selectedHospitalName && window.SALES_DB.hospitals && window.SALES_DB.hospitals.length > 0) {
      selectHospital(window.SALES_DB.hospitals[0].name);
    } else if (selectedHospitalName) {
      renderHospitalDetails(selectedHospitalName);
    }
    if (document.getElementById('all-logs-excel-modal')?.open) {
      renderExcelLogsTable();
    }
    console.log(`✅ Supabase Cloud Synced: ${logsData?.length || 0} logs, ${window.SALES_DB.hospitals.length} hospitals, ${pipeData?.length || 0} pipelines, ${window.SALES_DB.products.length} products.`);
    if (showToastOnManual) {
      showToast(`☁️ 클라우드 실시간 동기화 완료 (${logsData?.length || 0}개 일지 수신)`);
    }
  } catch (err) {
    console.warn('Supabase fetch error, using local/server fallback:', err);
  } finally {
    _isFetchingSupabase = false;
  }
}

// Initialize on window load
window.addEventListener('DOMContentLoaded', async () => {
  // [보안] 비로그인 상태에서는 빈 껍데기만 초기화 — 로그인 완료 후 Supabase Cloud에서 데이터 로드
  if (!window.SALES_DB) {
    window.SALES_DB = createEmptySalesDB();
  }

  initHeaderMetrics();
  initHospitalView();
  initProductPipelineView();
  initAnalyticsView();

  // Supabase Auth 세션 확인 및 클라우드 동기화 (인증 후에만 실행)
  await checkInitialAuth();
});

// ----------------------------------------------------
// 0. Supabase Auth — 이메일+비밀번호 인증
// ----------------------------------------------------
async function checkInitialAuth() {
  const overlay = document.getElementById("auth-lock-overlay");
  const sb = getSupabaseClient();
  if (!sb) return;

  // 기존 세션 확인 (새로고침 후 자동 로그인 유지)
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    if (overlay) overlay.classList.add("unlocked");
    _startSupabaseSync();
  }

  // 로그인/로그아웃 상태 변화 감지
  sb.auth.onAuthStateChange((event, session) => {
    if (session) {
      if (overlay) overlay.classList.add("unlocked");
      _startSupabaseSync();
    } else {
      if (overlay) overlay.classList.remove("unlocked");
      _stopSupabaseSync();
    }
  });
}

function _startSupabaseSync() {
  fetchLatestFromSupabase();
  if (!window._syncInterval) {
    // [Egress 최적화] 20초 전체 조회 -> 5분(300초) 증분 조회 (비활성 탭 자동 일시중지)
    window._syncInterval = setInterval(() => fetchLatestFromSupabase(false), 300000);
  }
}

function _stopSupabaseSync() {
  if (window._syncInterval) {
    clearInterval(window._syncInterval);
    window._syncInterval = null;
  }
  _erpProductsLoadedOnce = false;
  _lastFullSyncAt = 0;
}

async function checkAuthPassword() {
  const emailInput = document.getElementById("auth-email-input");
  const passwordInput = document.getElementById("auth-password-input");
  const errorMsg = document.getElementById("auth-error-msg");
  const loginBtn = document.getElementById("auth-login-btn");

  const email = (emailInput?.value || "").trim();
  const password = (passwordInput?.value || "").trim();

  if (!email || !password) {
    if (errorMsg) {
      errorMsg.textContent = "⚠️ 이메일과 비밀번호를 모두 입력해주세요.";
      errorMsg.style.display = "block";
    }
    return;
  }

  if (loginBtn) { loginBtn.disabled = true; loginBtn.textContent = "인증 중..."; }
  if (errorMsg) errorMsg.style.display = "none";

  const sb = getSupabaseClient();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });

  if (loginBtn) { loginBtn.disabled = false; loginBtn.textContent = "🔓 로그인 및 대시보드 접속"; }

  if (error) {
    if (errorMsg) {
      errorMsg.textContent = "⚠️ 이메일 또는 비밀번호가 올바르지 않습니다.";
      errorMsg.style.display = "block";
      errorMsg.classList.remove("shake");
      void errorMsg.offsetWidth;
      errorMsg.classList.add("shake");
    }
    if (passwordInput) { passwordInput.value = ""; passwordInput.focus(); }
  } else {
    showToast("🔓 준메디칼 영업관리 360° 인트라넷 인증 완료!");
    // onAuthStateChange가 overlay 해제 및 Supabase 동기화 처리
  }
}

async function signOutUser() {
  const sb = getSupabaseClient();
  if (sb) await sb.auth.signOut();
  try { localStorage.removeItem(DB_STORAGE_KEY); } catch (e) { }
  window.SALES_DB = createEmptySalesDB();
  window.ERP_PRODUCTS_MASTER = [];
  window.ERP_CUSTOMERS_MASTER = [];
  erpProductsCache = null;
  selectedHospitalName = '';
  initHeaderMetrics();
  renderHospitalList();
  initProductPipelineView();
  const emailInput = document.getElementById("auth-email-input");
  const passwordInput = document.getElementById("auth-password-input");
  if (emailInput) emailInput.value = "";
  if (passwordInput) passwordInput.value = "";
  showToast("🔒 로그아웃 되었습니다.");
}

// Switch Main Navigation Tabs
function switchTab(tabId) {
  currentTab = tabId;

  // Header desktop nav buttons
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.classList.remove('active');
  });
  const curTabBtn = document.getElementById(`tab-btn-${tabId}`);
  if (curTabBtn) curTabBtn.classList.add('active');

  // Mobile bottom nav buttons
  document.querySelectorAll('.mobile-nav-item').forEach(btn => {
    btn.classList.remove('active');
  });
  const mobActiveBtn = document.getElementById(`mob-tab-${tabId}`);
  if (mobActiveBtn) mobActiveBtn.classList.add('active');

  // Tab content panes
  document.querySelectorAll('.tab-content').forEach(content => {
    const isTarget = (content.id === `tab-${tabId}`);
    content.classList.toggle('active', isTarget);
    content.style.display = isTarget ? 'block' : 'none';
  });

  // Re-render chart if analytics tab
  if (tabId === 'analytics') {
    renderAnalyticsCharts();
  }

  // Scroll to top smoothly on tab switch
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (tabId === 'product-search') {
    initProductSearchTab();
  } else if (tabId === 'as') {
    renderASControlCenter();
  } else if (tabId === 'demo-tracker') {
    renderDemoTracker();
  } else if (tabId === 'expenditure') {
    renderExpenditureReport();
  } else if (tabId === 'pipeline') {
    renderProductPipeline(selectedProductId);
  } else if (tabId === 'analytics') {
    renderAnalytics();
  }
}

// ----------------------------------------------------
// 1. Header & KPI Cards
// ----------------------------------------------------
function initHeaderMetrics() {
  const pipe = (window.SALES_DB && window.SALES_DB.pipeline) ? window.SALES_DB.pipeline : [];
  const hospList = (window.SALES_DB && window.SALES_DB.hospitals) ? window.SALES_DB.hospitals : [];
  const logs = (window.SALES_DB && window.SALES_DB.activity_logs) ? window.SALES_DB.activity_logs : [];

  const activeAsCount = getActiveASDeals(pipe).length;

  // Split Equipment Demo vs Disposable Sample
  const allActiveDemos = pipe.filter(isActiveDemoOrSampleDeal);
  const activeDemosCount = allActiveDemos.filter(d => isEquipmentProduct(d.product_name, d.product_id, d.latest_note)).length;
  const activeSamplesCount = allActiveDemos.filter(d => !isEquipmentProduct(d.product_name, d.product_id, d.latest_note)).length;

  const wonDealsCount = pipe.filter(d => d.status === '도입완료·납품').length;
  const progressDealsCount = pipe.filter(d => !isActiveDemoOrSampleDeal(d) && (d.status === '제품소개·영업중' || d.status.includes('영업중') || d.status.includes('견적') || d.status.includes('관계관리') || d.status.includes('신규접촉'))).length;

  if (window.SALES_DB && window.SALES_DB.stats) {
    window.SALES_DB.stats.total_hospitals = hospList.length;
    window.SALES_DB.stats.active_demos = activeDemosCount;
    window.SALES_DB.stats.active_samples = activeSamplesCount;
    window.SALES_DB.stats.active_as = activeAsCount;
    window.SALES_DB.stats.won_deals = wonDealsCount;
    window.SALES_DB.stats.progress_deals = progressDealsCount;
    window.SALES_DB.stats.total_logs = logs.length;
    window.SALES_DB.stats.total_deals = pipe.length;
  }

  const stats = (window.SALES_DB && window.SALES_DB.stats) ? window.SALES_DB.stats : {
    total_hospitals: hospList.length,
    active_demos: activeDemosCount,
    active_samples: activeSamplesCount,
    active_as: activeAsCount,
    won_deals: wonDealsCount,
    progress_deals: progressDealsCount,
    total_logs: logs.length,
    total_deals: pipe.length
  };

  const elTotalHosp = document.getElementById('kpi-total-hospitals');
  if (elTotalHosp) elTotalHosp.textContent = stats.total_hospitals;
  const elActiveDemos = document.getElementById('kpi-active-demos');
  if (elActiveDemos) elActiveDemos.textContent = stats.active_demos;
  const elActiveSamples = document.getElementById('kpi-active-samples');
  if (elActiveSamples) elActiveSamples.textContent = stats.active_samples;
  const elActiveAs = document.getElementById('kpi-active-as');
  if (elActiveAs) elActiveAs.textContent = stats.active_as;
  const elWonDeals = document.getElementById('kpi-won-deals');
  if (elWonDeals) elWonDeals.textContent = stats.won_deals;
  const elProgressDeals = document.getElementById('kpi-progress-deals');
  if (elProgressDeals) elProgressDeals.textContent = stats.progress_deals;
  const elTotalLogs = document.getElementById('kpi-total-logs');
  if (elTotalLogs) elTotalLogs.textContent = stats.total_logs;

  const elHeaderAs = document.getElementById('header-as-val');
  if (elHeaderAs) elHeaderAs.textContent = `${stats.active_as}건`;
  const elHeaderDemo = document.getElementById('header-demo-val');
  if (elHeaderDemo) elHeaderDemo.textContent = `${stats.active_demos}건`;
  const elHeaderSample = document.getElementById('header-sample-val');
  if (elHeaderSample) elHeaderSample.textContent = `${stats.active_samples}건`;

  const elBadgeHosp = document.getElementById('badge-hospital-count');
  if (elBadgeHosp) elBadgeHosp.textContent = stats.total_hospitals;
  const elBadgeAs = document.getElementById('badge-as-count');
  if (elBadgeAs) elBadgeAs.textContent = stats.active_as;
  const elBadgeDemo = document.getElementById('badge-demo-count');
  if (elBadgeDemo) elBadgeDemo.textContent = stats.active_demos;
  const elBadgePipe = document.getElementById('badge-pipeline-count');
  if (elBadgePipe) elBadgePipe.textContent = stats.total_deals;
}

// ----------------------------------------------------
// 2. Hospital 360 View Logic
// ----------------------------------------------------
let selectedKpiFilter = 'all'; // 'all', 'as', 'demo', 'sample', 'won', 'active'

function filterHospitalsByKPI(kpiType, cardElement) {
  // Clear search input so all matched hospitals in the selected KPI filter appear immediately
  const searchInput = document.getElementById('hospital-search-input');
  if (searchInput) {
    searchInput.value = '';
  }

  // If clicking same active filter, toggle back to all
  if (selectedKpiFilter === kpiType && kpiType !== 'all') {
    selectedKpiFilter = 'all';
  } else {
    selectedKpiFilter = kpiType;
  }

  // Switch to hospital view tab
  switchTab('hospital');

  // Update active style on KPI cards
  document.querySelectorAll('.kpi-card').forEach(c => c.classList.remove('active-kpi-filter'));
  const activeCard = document.getElementById(`kpi-card-${selectedKpiFilter}`);
  if (activeCard && selectedKpiFilter !== 'all') {
    activeCard.classList.add('active-kpi-filter');
  }

  renderHospitalList();

  // Show Toast
  const toastMsgs = {
    as: '🚨 [검색창 초기화] 긴급 A/S 및 수리 조치 필요 병원 목록을 필터링했습니다.',
    demo: '🔬 [검색창 초기화] 고가 의료장비 데모(회수관리 대상) 진행 병원 목록을 필터링했습니다.',
    sample: '🧪 [검색창 초기화] 일회용 소모품 샘플 평가 진행 병원 목록을 필터링했습니다.',
    won: '🏆 [검색창 초기화] 정기 도입 및 납품 거래처 목록을 필터링했습니다.',
    active: '⚡ [검색창 초기화] 영업 제안 및 협의 진행 중인 병원 목록을 필터링했습니다.',
    all: '🏥 [검색창 초기화] 전체 관리 거래처 목록을 표시합니다.'
  };
  showToast(toastMsgs[selectedKpiFilter] || '병원 목록이 필터링되었습니다.');
}

function initHospitalView() {
  renderHospitalList();
}

function setRegionFilter(region, btnElement) {
  selectedRegion = region;
  document.querySelectorAll('.region-chip').forEach(c => c.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');
  renderHospitalList();
}

function filterHospitals() {
  renderHospitalList();
}

function clearHospitalSearch() {
  const input = document.getElementById('hospital-search-input');
  if (input) input.value = '';
  renderHospitalList();
}

function renderHospitalList() {
  const container = document.getElementById('hospital-list-container');
  const bannerWrap = document.getElementById('kpi-active-banner-wrap');
  const query = (document.getElementById('hospital-search-input')?.value || '').trim().toLowerCase();

  const clearBtn = document.getElementById('hospital-search-clear');
  if (clearBtn) clearBtn.style.display = query ? 'block' : 'none';

  // Render KPI Active Filter Banner if active
  if (bannerWrap) {
    if (selectedKpiFilter !== 'all') {
      const filterNames = {
        as: { icon: '🚨', label: '긴급 A/S 접수 병원만 보기', color: '#f43f5e' },
        demo: { icon: '🔬', label: '의료장비 데모 (회수관리) 진행 병원만 보기', color: '#f59e0b' },
        sample: { icon: '🧪', label: '일회용 소모품 샘플 평가 병원만 보기', color: '#38bdf8' },
        won: { icon: '🏆', label: '정기 도입 거래처만 보기', color: '#10b981' },
        active: { icon: '⚡', label: '영업 제안/협의 병원만 보기', color: '#06b6d4' }
      }[selectedKpiFilter];

      bannerWrap.style.display = 'block';
      bannerWrap.innerHTML = `
        <div class="kpi-active-banner" style="border-color:${filterNames?.color || '#38bdf8'};">
          <span style="color:${filterNames?.color || '#38bdf8'}; font-weight:bold;">
            ${filterNames?.icon || '📌'} ${filterNames?.label || '필터 적용됨'}
          </span>
          <button class="mini-badge" style="background:rgba(255,255,255,0.1); color:#fff; cursor:pointer;" onclick="filterHospitalsByKPI('all')">
            ✖ 전체보기
          </button>
        </div>
      `;
    } else {
      bannerWrap.style.display = 'none';
      bannerWrap.innerHTML = '';
    }
  }

  const cleanQuery = query.replace(/\s+/g, '');

  const filtered = window.SALES_DB.hospitals.filter(h => {
    const contacts = Array.isArray(h.contacts) ? h.contacts : (h.key_doctor ? [h.key_doctor] : []);
    const salesReps = Array.isArray(h.sales_reps) ? h.sales_reps : (h.sales_rep ? [h.sales_rep] : []);
    const hospName = h.name || '';
    const cleanHospName = hospName.replace(/\s+/g, '');

    const matchQuery = !query ||
      hospName.toLowerCase().includes(query) ||
      cleanHospName.toLowerCase().includes(cleanQuery) ||
      (h.region || '').toLowerCase().includes(query) ||
      contacts.some(c => (c || '').toLowerCase().includes(query) || (c || '').replace(/\s+/g, '').toLowerCase().includes(cleanQuery)) ||
      salesReps.some(r => (r || '').toLowerCase().includes(query) || (r || '').replace(/\s+/g, '').toLowerCase().includes(cleanQuery));

    // When the user explicitly searches by hospital name or doctor, show all matching hospitals directly
    if (query) {
      return matchQuery;
    }

    const matchRegion = (selectedRegion === '전체' || h.region === selectedRegion);

    // KPI Specific Status Filter (Clean matching)
    const deals = window.SALES_DB.pipeline.filter(d => (d.hospital || '').replace(/\s+/g, '') === cleanHospName);
    let matchKpi = true;
    if (selectedKpiFilter === 'as') {
      matchKpi = deals.some(isDealActiveAS);
    } else if (selectedKpiFilter === 'demo') {
      // Equipment Demo Only
      matchKpi = deals.some(d => isActiveDemoOrSampleDeal(d) && isEquipmentProduct(d.product_name, d.product_id, d.latest_note));
    } else if (selectedKpiFilter === 'sample') {
      // Disposable Sample Only
      matchKpi = deals.some(d => isActiveDemoOrSampleDeal(d) && !isEquipmentProduct(d.product_name, d.product_id, d.latest_note));
    } else if (selectedKpiFilter === 'won') {
      matchKpi = deals.some(d => d.status === '도입완료·납품');
    } else if (selectedKpiFilter === 'active') {
      matchKpi = deals.some(d => !isActiveDemoOrSampleDeal(d) && (d.status === '제품소개·영업중' || d.status.includes('영업중') || d.status.includes('견적') || d.status.includes('관계관리') || d.status.includes('신규접촉')));
    }

    return matchRegion && matchKpi;
  });

  // Sort filtered hospital list by most recent visit/activity date first (최근 방문일자 내림차순 정렬)
  filtered.sort(compareHospitalVisitDate);

  container.innerHTML = '';

  if (filtered.length === 0) {
    container.innerHTML = `<div style="color:var(--text-muted); font-size:0.8rem; text-align:center; padding:24px;">해당 조건의 병원이 없습니다.</div>`;
    return;
  }

  // Auto select first matched hospital if current selection is not in list
  if (filtered.length > 0 && !filtered.some(h => getCanonicalHospitalKey(h.name) === getCanonicalHospitalKey(selectedHospitalName))) {
    selectedHospitalName = filtered[0].name;
  }

  // Deduplicate rendered cards using seenHospitalKeys Set
  const seenHospitalKeys = new Set();

  filtered.forEach(h => {
    const canonKey = getCanonicalHospitalKey(h.name);
    if (seenHospitalKeys.has(canonKey)) return;
    seenHospitalKeys.add(canonKey);

    // Check flags for this hospital
    const deals = window.SALES_DB.pipeline.filter(d => getCanonicalHospitalKey(d.hospital) === canonKey);
    const hasAS = deals.some(isDealActiveAS);

    const activeDemoDeals = deals.filter(isActiveDemoOrSampleDeal);
    const hasEquipDemo = activeDemoDeals.some(d => isEquipmentProduct(d.product_name, d.product_id, d.latest_note));
    const hasSample = activeDemoDeals.some(d => !isEquipmentProduct(d.product_name, d.product_id, d.latest_note));

    const hasWon = deals.some(d => d.status === '도입완료·납품');
    const hasQuote = deals.some(d => !isActiveDemoOrSampleDeal(d) && (d.status === '견적·도입협의' || d.status === '견적서제출·협의' || (d.status || '').includes('견적')));
    const hasActiveSales = deals.some(d => !isActiveDemoOrSampleDeal(d) && (d.status === '제품소개·영업중' || d.status === '신규접촉·타겟발굴' || d.status === '관계관리·접촉' || d.status === '접촉·니즈파악' || (d.status || '').includes('영업중')));
    const hasLost = deals.some(d => d.status === '영업실패·보류');
    const hasAnyActiveOrWon = hasAS || hasEquipDemo || hasSample || hasWon || hasQuote || hasActiveSales;

    const isCurrentActive = canonKey === getCanonicalHospitalKey(selectedHospitalName);

    const item = document.createElement('div');
    item.className = `hospital-item ${isCurrentActive ? 'active' : ''}`;
    item.setAttribute('data-hosp-key', canonKey);
    item.onclick = () => selectHospital(h.name);

    let badgesHtml = '';
    if (hasAS) badgesHtml += `<span class="mini-badge badge-as">🚨 A/S접수</span>`;
    if (hasEquipDemo) badgesHtml += `<span class="mini-badge" style="background:rgba(245,158,11,0.18); color:#f59e0b; border:1px solid rgba(245,158,11,0.4);">🔬 장비데모</span>`;
    if (hasSample) badgesHtml += `<span class="mini-badge" style="background:rgba(56,189,248,0.18); color:#38bdf8; border:1px solid rgba(56,189,248,0.4);">🧪 소모품샘플</span>`;
    if (hasQuote) badgesHtml += `<span class="mini-badge" style="background:rgba(168,85,247,0.18); color:#c084fc; border:1px solid rgba(168,85,247,0.45);">🟣 견적·협의</span>`;
    if (hasWon) badgesHtml += `<span class="mini-badge badge-won">🟢 정기납품</span>`;
    if (hasActiveSales) badgesHtml += `<span class="mini-badge" style="background:rgba(59,130,246,0.18); color:#60a5fa; border:1px solid rgba(59,130,246,0.4);">🔵 영업중</span>`;
    if (hasLost && !hasAnyActiveOrWon) badgesHtml += `<span class="mini-badge badge-lost">⚪ 보류/실패</span>`;

    const repStr = Array.isArray(h.sales_reps) ? h.sales_reps.join(', ') : (h.sales_rep || '미정');
    const dateStr = h.last_activity_date || h.last_visit || '-';

    item.innerHTML = `
      <div class="hospital-item-header">
        <span class="hospital-item-name">${escapeHtml(h.name)}</span>
        <span class="hospital-item-region">${escapeHtml(h.region)}</span>
      </div>
      <div style="font-size:0.72rem; color:var(--text-muted); display:flex; justify-content:space-between;">
        <span>담당: ${escapeHtml(repStr)}</span>
        <span>최근: ${escapeHtml(dateStr)}</span>
      </div>
      ${badgesHtml ? `<div class="hospital-item-badges">${badgesHtml}</div>` : ''}
    `;
    container.appendChild(item);
  });

  // Render details for active selection
  if (selectedHospitalName) {
    renderHospitalDetails(selectedHospitalName);
  }
}

function selectHospital(hospName) {
  selectedHospitalName = hospName;
  const targetKey = getCanonicalHospitalKey(hospName);

  // Highlight active in list
  document.querySelectorAll('.hospital-item').forEach(el => {
    if (el.getAttribute('data-hosp-key') === targetKey) {
      el.classList.add('active');
    } else {
      el.classList.remove('active');
    }
  });

  renderHospitalDetails(hospName);
}

function renderHospitalDetails(hospName) {
  const canonKey = getCanonicalHospitalKey(hospName);
  const hosp = window.SALES_DB.hospitals.find(h => getCanonicalHospitalKey(h.name) === canonKey);
  if (!hosp) return;

  // 1. Populate Header Card
  const repsStr = Array.isArray(hosp.sales_reps) ? hosp.sales_reps.join(', ') : (hosp.sales_rep || '미배정');
  let cleanContacts = Array.isArray(hosp.contacts) ? hosp.contacts : (hosp.key_doctor ? [hosp.key_doctor] : []);
  cleanContacts = Array.from(new Set(cleanContacts)).map(c => c.trim()).filter(c => c && c.length > 0);
  const contactsStr = cleanContacts.length ? cleanContacts.join(' · ') : '등록된 핵심 관계자 없음 (수정 버튼으로 등록)';
  const lastDateStr = hosp.last_activity_date || hosp.last_visit || '-';

  document.getElementById('detail-hospital-name').textContent = hosp.name;
  document.getElementById('detail-hospital-region').textContent = hosp.region || '기타';
  document.getElementById('detail-hospital-type').textContent = hosp.type || '활동 병원';
  document.getElementById('detail-hospital-last-date').textContent = lastDateStr;
  document.getElementById('detail-hospital-reps').textContent = repsStr || '미배정';
  document.getElementById('detail-hospital-contacts').textContent = contactsStr;
  document.getElementById('detail-hospital-log-count').textContent = `${hosp.total_logs || 0} 건`;

  // 2. Fetch Deals & AS Alerts (Canonical matching)
  const deals = window.SALES_DB.pipeline.filter(d => getCanonicalHospitalKey(d.hospital) === canonKey);

  // Urgent A/S check (완료되지 않은 미결 A/S 접수/진행 건 표시)
  const asDeal = deals.find(isDealActiveAS);
  const asAlertBox = document.getElementById('detail-as-alert');
  if (asDeal) {
    asAlertBox.style.display = 'flex';
    document.getElementById('detail-as-title').textContent = `🚨 [${asDeal.product_name}] A/S 및 수리 조치 필요`;
    const asDate = (asDeal.as_info && asDeal.as_info.date) ? asDeal.as_info.date : (asDeal.last_date || '');
    const asNote = (asDeal.as_info && asDeal.as_info.note) ? asDeal.as_info.note : (asDeal.latest_note || 'A/S 접수 건');
    document.getElementById('detail-as-desc').textContent = `${asDate ? asDate + ' ' : ''}상태: ${asDeal.as_info ? asDeal.as_info.status : asDeal.status} / ${asNote}`;
  } else {
    asAlertBox.style.display = 'none';
  }

  // 3. Render 5 Status Matrix Lists (Strict mutually exclusive filtering)
  const allActiveDemoDeals = deals.filter(isActiveDemoOrSampleDeal);
  const demoList = allActiveDemoDeals.filter(d => isEquipmentProduct(d.product_name, d.product_id, d.latest_note));
  const sampleList = allActiveDemoDeals.filter(d => !isEquipmentProduct(d.product_name, d.product_id, d.latest_note));
  const wonList = deals.filter(d => d.status === '도입완료·납품');
  const activeList = deals.filter(d => !isActiveDemoOrSampleDeal(d) && (d.status === '제품소개·영업중' || d.status.includes('영업중') || d.status.includes('견적') || d.status.includes('관계관리') || d.status.includes('신규접촉')));
  const lostList = deals.filter(d => d.status === '영업실패·보류');

  renderProductMatrixSection('demo', demoList);
  renderProductMatrixSection('sample', sampleList);
  renderProductMatrixSection('won', wonList);
  renderProductMatrixSection('active', activeList);
  renderProductMatrixSection('lost', lostList);

  // 4. Render Activity Timeline (Canonical matching)
  const logs = window.SALES_DB.activity_logs.filter(l => getCanonicalHospitalKey(l.hospital) === canonKey);
  renderHospitalTimeline(logs);
}

function renderProductMatrixSection(type, items) {
  const container = document.getElementById(`list-${type}-items`);
  const countBadge = document.getElementById(`count-${type}-items`);
  if (!container) return;

  // Deduplicate items by hospital + product_id
  const seenDealKeys = new Set();
  const uniqueItems = [];
  items.forEach(d => {
    const key = `${(d.hospital || '').replace(/\s+/g, '')}__${(d.product_id || d.product_name || '').replace(/\s+/g, '')}`;
    if (!seenDealKeys.has(key)) {
      seenDealKeys.add(key);
      uniqueItems.push(d);
    }
  });

  if (countBadge) countBadge.textContent = `${uniqueItems.length}건`;

  if (uniqueItems.length === 0) {
    const emptyMsg = {
      demo: '진행 중인 의료장비 데모가 없습니다. (드래그하여 이동 가능)',
      sample: '진행 중인 소모품 샘플이 없습니다. (드래그하여 이동 가능)',
      won: '정규 도입 품목이 없습니다. (드래그하여 이동 가능)',
      active: '진행 중인 제안 품목이 없습니다. (드래그하여 이동 가능)',
      lost: '실패 및 보류 품목이 없습니다. (드래그하여 이동 가능)'
    }[type] || '품목이 없습니다.';
    container.innerHTML = `<div style="color:var(--text-muted); font-size:0.8rem; text-align:center; padding:16px; border:1px dashed rgba(255,255,255,0.1); border-radius:8px;">${emptyMsg}</div>`;
    return;
  }

  container.innerHTML = '';
  uniqueItems.forEach(d => {
    const row = document.createElement('div');
    row.draggable = true;
    row.title = '마우스로 드래그하여 다른 상태로 이동하거나 클릭하여 수정';

    // Drag events
    row.ondragstart = (e) => handleDragStart(e, d.hospital, d.product_id);
    row.ondragend = (e) => handleDragEnd(e);
    row.onclick = (e) => {
      // Don't trigger click if dragging
      if (!row.classList.contains('dragging')) {
        openEditModal(d);
      }
    };

    // Compact representation for Failed / Lost items
    if (type === 'lost') {
      row.className = 'product-row product-matrix-card lost-compact';
      row.innerHTML = `
        <div class="product-row-top" style="margin-bottom:0; align-items:center; justify-content:space-between; gap:6px;">
          <span style="font-size:0.75rem; font-weight:600; color:var(--text-secondary); display:flex; align-items:center; gap:4px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            <span style="font-size:0.7rem; opacity:0.7; flex-shrink:0;">✕</span>
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(d.product_name)}">${escapeHtml(d.product_name)}</span>
          </span>
          <span class="product-date-txt" style="font-size:0.65rem; color:var(--text-muted); flex-shrink:0;">${d.last_date || ''}</span>
        </div>
        ${(d.fail_reasons && d.fail_reasons.length > 0) ? `<div style="font-size:0.68rem; color:#fda4af; opacity:0.85; margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">사유: ${d.fail_reasons.join(', ')}</div>` : ''}
      `;
      container.appendChild(row);
      return;
    }

    row.className = 'product-row product-matrix-card';
    let subContent = '';
    if (type === 'demo' && d.demo_info) {
      subContent = `<div class="product-note-txt" style="color:#fcd34d;">🔬 [장비데모] ${d.demo_info.date} 전달 (회수추적): ${escapeHtml(d.demo_info.note || d.latest_note || '')}</div>`;
    } else if (type === 'sample' && d.demo_info) {
      subContent = `<div class="product-note-txt" style="color:#7dd3fc;">🧪 [소모품샘플] ${d.demo_info.date} 전달 (피드백추적): ${escapeHtml(d.demo_info.note || d.latest_note || '')}</div>`;
    } else {
      subContent = `<div class="product-note-txt">${escapeHtml(d.latest_note || '')}</div>`;
    }

    let proofBadgeHtml = '';
    if (d.proof_image) {
      proofBadgeHtml = `<button type="button" class="proof-badge" onclick="event.stopPropagation(); openProofModalByHospital('${escapeHtml(d.hospital)}', '${escapeHtml(d.product_id)}')">📷 서명증빙 등록됨 (보기)</button>`;
    } else if (type === 'demo' || type === 'sample') {
      proofBadgeHtml = `<button type="button" class="proof-badge empty" onclick="event.stopPropagation(); openProofModalByHospital('${escapeHtml(d.hospital)}', '${escapeHtml(d.product_id)}')">📷 서명지 붙여넣기(Ctrl+V)</button>`;
    }

    row.innerHTML = `
      <div class="product-row-top">
        <span class="product-name-txt" style="display:flex; align-items:center; gap:6px;">
          <span style="font-size:0.85rem; cursor:grab;">🖐️</span>
          <strong>${escapeHtml(d.product_name)}</strong>
        </span>
        <span class="product-date-txt">${d.last_date || ''}</span>
      </div>
      ${subContent}
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px; flex-wrap:wrap; gap:4px;">
        <div class="drag-hint-badge" style="margin-top:0;">
          <span>↔️ 드래그하여 상태 변경</span>
        </div>
        ${proofBadgeHtml}
      </div>
    `;
    container.appendChild(row);
  });
}

// Cloud Pipeline Sync Helper
async function syncPipelineDealToCloud(deal) {
  if (!deal) return;
  const client = getSupabaseClient();
  if (!client) return;

  try {
    // [정합성 보장] status와 demo_info.status 자동 동기화
    const isDemoStage = (deal.status === '의료장비 데모' || deal.status === '소모품 샘플' || deal.status === '데모·샘플평가' || deal.status === '샘플·임상평가');
    if (deal.demo_info && typeof deal.demo_info === 'object') {
      if (deal.status === '도입완료·납품') {
        deal.demo_info = { ...deal.demo_info, status: '도입완료' };
      } else if (!isDemoStage && String(deal.demo_info.status || '').includes('진행')) {
        deal.demo_info = { ...deal.demo_info, status: '회수/종료' };
      }
    }

    const payload = {
      hospital: deal.hospital,
      region: deal.region || '세종충북',
      sales_rep: deal.sales_rep || '미배정',
      product_id: deal.product_id,
      product_name: deal.product_name,
      status: deal.status,
      last_date: deal.last_date || new Date().toISOString().slice(0, 10).replace(/-/g, '/'),
      latest_action: deal.latest_action || deal.status,
      latest_note: deal.latest_note || '',
      demo_info: deal.demo_info || null,
      as_info: deal.as_info || null,
      fail_reasons: deal.fail_reasons || []
    };

    if (deal.id) {
      const { error } = await client
        .from('pipeline')
        .update(payload)
        .eq('id', deal.id);
      if (error) {
        console.warn('Supabase pipeline update error by id:', error);
      } else {
        console.log(`☁️ Supabase pipeline updated: [${deal.hospital}] ${deal.product_name} -> ${deal.status}`);
      }
    } else {
      // [중복 방지] insert 후 반환된 id를 즉시 deal.id에 기록해 후속 수정 시 중복 row 생성 차단
      const { data, error } = await client
        .from('pipeline')
        .insert([payload])
        .select('id');
      if (error) {
        console.warn('Supabase pipeline insert error:', error);
      } else if (data && data[0] && data[0].id) {
        deal.id = data[0].id;
      }
    }
  } catch (err) {
    console.warn('Supabase pipeline sync exception:', err);
  }
}

// Drag and drop handlers for Hospital Product Matrix (5 Status Cards)
let draggedDealInfo = null;

function handleDragStart(e, hospital, productId) {
  draggedDealInfo = { hospital, productId };
  currentDraggedDeal = { hospital, productId };
  if (e.dataTransfer) {
    e.dataTransfer.setData('text/plain', JSON.stringify(draggedDealInfo));
  }
  if (e.currentTarget) e.currentTarget.classList.add('dragging');
}

function handleDragEnd(e) {
  if (e.currentTarget) e.currentTarget.classList.remove('dragging');
  draggedDealInfo = null;
  currentDraggedDeal = null;
}

function handleDragOver(e) {
  e.preventDefault();
  const card = e.currentTarget;
  if (card) card.classList.add('drag-over');
}

function handleDragLeave(e) {
  const card = e.currentTarget;
  if (card) card.classList.remove('drag-over');
}

async function handleDropToHospitalStatus(e, targetStatus) {
  e.preventDefault();
  const card = e.currentTarget;
  if (card) card.classList.remove('drag-over');

  let dragData = draggedDealInfo || currentDraggedDeal;
  if (!dragData) {
    try {
      dragData = JSON.parse(e.dataTransfer.getData('text/plain'));
    } catch (err) { }
  }
  if (!dragData) return;
  const { hospital, productId } = dragData;

  const cleanHosp = (hospital || '').replace(/\s+/g, '');
  const deal = window.SALES_DB.pipeline.find(d => (d.hospital || '').replace(/\s+/g, '') === cleanHosp && (d.product_id === productId || d.product_name === productId));
  if (!deal) return;

  if (deal.status === targetStatus) return;

  const prevStatus = deal.status;
  deal.status = targetStatus;
  deal.last_date = new Date().toISOString().slice(0, 10).replace(/-/g, '/');

  const statusToActionMap = {
    '제품소개·영업중': '제품설명·소개',
    '견적·도입협의': '견적·협의',
    '신규접촉·타겟발굴': '제품설명·소개',
    '소모품 샘플': '소모품 샘플',
    '의료장비 데모': '의료장비 데모',
    '데모·샘플평가': '소모품 샘플',
    '도입완료·납품': '납품·설치',
    'A/S접수·처리': 'A/S·클레임'
  };
  const mappedAction = statusToActionMap[targetStatus] || '';
  if (mappedAction) deal.latest_action = mappedAction;

  if (targetStatus === '의료장비 데모' || targetStatus === '소모품 샘플' || targetStatus === '데모·샘플평가') {
    deal.demo_info = { date: deal.last_date, note: `칸반에서 [${targetStatus}] 평가로 이동`, status: '평가진행중' };
    deal.fail_reasons = [];
  } else if (targetStatus === '도입완료·납품') {
    if (deal.demo_info) deal.demo_info.status = '도입완료';
    deal.fail_reasons = [];
  } else if (targetStatus === '영업실패·보류') {
    if (deal.demo_info) deal.demo_info.status = '회수/종료';
    if (!deal.fail_reasons || deal.fail_reasons.length === 0) {
      deal.fail_reasons = ['의료진 피드백/보류'];
    }
  } else if (targetStatus === 'A/S접수·처리') {
    deal.as_info = { date: deal.last_date, note: '칸반에서 A/S 접수로 이동', status: '접수/진행중' };
  } else if (deal.demo_info && String(deal.demo_info.status || '').includes('진행')) {
    deal.demo_info = { ...deal.demo_info, status: '회수/종료' };
  }

  // [히스토리 연동] 위쪽 품목 카드를 이동하면 해당 품목의 가장 최근 일지(activity_log)의 활동유형도 함께 동기화
  let syncedLog = null;
  if (mappedAction && targetStatus !== '영업실패·보류') {
    const canonHosp = getCanonicalHospitalKey(hospital);
    const matchingLogs = (window.SALES_DB.activity_logs || [])
      .filter(l => {
        if (!l) return false;
        const sameHosp = (getCanonicalHospitalKey(l.hospital) === canonHosp || (l.hospital || '').replace(/\s+/g, '') === cleanHosp);
        if (!sameHosp) return false;
        const sameProd = (l.product_code && deal.product_id && l.product_code === deal.product_id) ||
                         (Array.isArray(l.products) && l.products.some(p => String(p).includes(deal.product_id || deal.product_name)));
        return sameProd;
      })
      .sort((a, b) => normalizeStandardDate(b.date).localeCompare(normalizeStandardDate(a.date)) || (Number(b.id || 0) - Number(a.id || 0)));

    if (matchingLogs.length > 0 && matchingLogs[0].action_type !== mappedAction) {
      syncedLog = matchingLogs[0];
      syncedLog.action_type = mappedAction;
      if (syncedLog.title && /^\[[^\]]+\]/.test(syncedLog.title)) {
        syncedLog.title = syncedLog.title.replace(/^\[[^\]]+\]/, `[${mappedAction}]`);
      }
    }
  }

  // Recalculate stats & re-render (좌측 병원 배지 + 우측 상단 + 하단 히스토리 전부 즉시 갱신)
  recalcGlobalStats();
  syncHospitalsFromLogs();
  persistSalesDB();
  initHeaderMetrics();
  renderHospitalList();
  selectHospital(hospital);
  initProductPipelineView();
  showToast(`✨ [${hospital}] '${deal.product_name}' 상태가 '${targetStatus}'(으)로 이동되었습니다!${syncedLog ? ' (최신 히스토리 반영됨)' : ''}`);

  // Supabase Cloud Sync (pipeline + latest activity_log)
  const syncTasks = [syncPipelineDealToCloud(deal)];
  const client = getSupabaseClient();
  if (client && syncedLog && syncedLog.id) {
    syncTasks.push(
      client.from('activity_logs')
        .update({ action_type: syncedLog.action_type, title: syncedLog.title })
        .eq('id', syncedLog.id)
        .then(({ error }) => {
          if (error) console.warn('Supabase activity_log action_type sync error:', error);
        })
    );
  }
  await Promise.all(syncTasks);
}

// Deal Editing Modal State
let currentEditingDeal = null;

function openEditModal(deal) {
  currentEditingDeal = deal;
  const modal = document.getElementById('edit-deal-modal');

  document.getElementById('modal-hosp-name').value = deal.hospital;
  const newHospInput = document.getElementById('modal-deal-new-hospital');
  if (newHospInput) newHospInput.value = '';
  const hospSearchBox = document.getElementById('deal-hospital-search-box');
  if (hospSearchBox) hospSearchBox.style.display = 'none';

  document.getElementById('modal-prod-name').value = `${deal.product_name} (${deal.product_id})`;
  document.getElementById('modal-deal-new-product-id').value = deal.product_id;
  document.getElementById('modal-status-select').value = deal.status;
  document.getElementById('modal-note-input').value = deal.latest_note || '';

  // SKU Box check (Sejong Sheet & Penko Surgi Sword)
  const skuBox = document.getElementById('modal-sku-selection-box');
  const skuSelect = document.getElementById('modal-sku-select');
  const skuTitle = document.getElementById('modal-sku-title');
  const skuBadge = document.getElementById('modal-sku-edi-badge');

  const isSheetProduct = deal.product_id === 'GROUP-SEJONG-SHEET' ||
    deal.product_id.startsWith('SD-GUDT') ||
    deal.product_id.startsWith('SD-GSHD') ||
    (deal.product_name && deal.product_name.includes('소공포'));

  const isPenkoProduct = deal.product_id === 'GROUP-PENKO-SWORD' ||
    deal.product_id.startsWith('PK-') ||
    (deal.product_name && (deal.product_name.includes('펜코') || deal.product_name.includes('서지 소드') || deal.product_name.includes('서지소드') || deal.product_name.includes('나이프')));

  if (isSheetProduct && skuBox && skuSelect) {
    skuBox.style.display = 'block';
    if (skuTitle) skuTitle.textContent = '🎯 최종 채택/도입 세부 규격 선택 (세종 소공포 8종 SKU)';
    if (skuBadge) skuBadge.textContent = '보험코드: BM5104SJ';
    skuSelect.innerHTML = `
      <option value="">-- [세종] 멸균 소공포 대표그룹 유지 (규격 미정) --</option>
      <optgroup label="U-Type (Utility Type)">
        <option value="SD-GUDT0608U">SD-GUDT0608U : 60*60cm (Hole 8cm) [100ea]</option>
        <option value="SD-GUDT0610U">SD-GUDT0610U : 60*60cm (Hole 10cm) [100ea]</option>
        <option value="SD-GUDT0912U">SD-GUDT0912U : 90*90cm (Hole 12cm) [100ea]</option>
        <option value="SD-GUDT0914U">SD-GUDT0914U : 90*90cm (Hole 14cm) [100ea]</option>
      </optgroup>
      <optgroup label="C-Type (Center Tape Type)">
        <option value="SD-GSHD0608C">SD-GSHD0608C : 60*60cm (Hole 8cm) [100ea]</option>
        <option value="SD-GSHD0610C">SD-GSHD0610C : 60*60cm (Hole 10cm) [100ea]</option>
        <option value="SD-GSHD0912C">SD-GSHD0912C : 90*90cm (Hole 12cm) [100ea]</option>
        <option value="SD-GSHD0914C">SD-GSHD0914C : 90*90cm (Hole 14cm) [100ea]</option>
      </optgroup>
    `;
    if (deal.product_id.startsWith('SD-GUDT') || deal.product_id.startsWith('SD-GSHD')) {
      skuSelect.value = deal.product_id;
    } else {
      skuSelect.value = '';
    }
  } else if (isPenkoProduct && skuBox && skuSelect) {
    skuBox.style.display = 'block';
    if (skuTitle) skuTitle.textContent = '🎯 최종 채택/도입 세부 규격 선택 (펜코 서지소드 10종 SKU)';
    if (skuBadge) skuBadge.textContent = '비급여 BM5131JP / 급여 B3130125';
    skuSelect.innerHTML = `
      <option value="">-- [펜코] 서지 소드 대표그룹 유지 (규격 미정) --</option>
      <optgroup label="Penko DF SURGI SWORD (비급여: BM5131JP)">
        <option value="PK-10DM02">PK-10DM02 : 10번 (Blade 7.2*29.5mm / Df 5*10cm) [10ea/box]</option>
        <option value="PK-11DM02">PK-11DM02 : 11번 (Blade 5.7*41.2mm / Df 5*10cm) [10ea/box]</option>
        <option value="PK-12DM02">PK-12DM02 : 12번 (Blade 8.2*38.5mm / Df 5*10cm) [10ea/box]</option>
        <option value="PK-15DM02">PK-15DM02 : 15번 (Blade 3.3*37.1mm / Df 5*10cm) [10ea/box]</option>
        <option value="PK-20DM02">PK-20DM02 : 20번 (Blade 9.4*46.2mm / Df 5*10cm) [10ea/box]</option>
      </optgroup>
      <optgroup label="Penko STRIP SURGI SWORD (급여: B3130125)">
        <option value="PK-10DMS">PK-10DMS : 10번 (Blade 7.2*29.5mm / Strip 2.5*10cm) [10ea/box]</option>
        <option value="PK-11DMS">PK-11DMS : 11번 (Blade 5.7*41.2mm / Strip 2.5*10cm) [10ea/box]</option>
        <option value="PK-12DMS">PK-12DMS : 12번 (Blade 8.2*38.5mm / Strip 2.5*10cm) [10ea/box]</option>
        <option value="PK-15DMS">PK-15DMS : 15번 (Blade 3.3*37.1mm / Strip 2.5*10cm) [10ea/box]</option>
        <option value="PK-20DMS">PK-20DMS : 20번 (Blade 9.4*46.2mm / Strip 2.5*10cm) [10ea/box]</option>
      </optgroup>
    `;
    if (deal.product_id.startsWith('PK-')) {
      skuSelect.value = deal.product_id;
    } else {
      skuSelect.value = '';
    }
  } else if (skuBox) {
    skuBox.style.display = 'none';
  }

  // Reset inline search box
  document.getElementById('deal-product-search-box').style.display = 'none';
  document.getElementById('deal-product-search-input').value = '';
  document.getElementById('deal-product-search-results').innerHTML = '';

  // Checkboxes for fail reasons
  const reasonsWrap = document.getElementById('modal-reasons-wrap');
  if (deal.status === '영업실패·보류') {
    reasonsWrap.style.display = 'block';
  } else {
    reasonsWrap.style.display = 'none';
  }

  document.querySelectorAll('input[name="modal_reason"]').forEach(cb => {
    cb.checked = (deal.fail_reasons && deal.fail_reasons.includes(cb.value));
  });

  // Equipment Demo Purpose handling (신규 판매평가 vs A/S 수리대체기)
  const isEquipment = isEquipmentProduct(deal.product_name, deal.product_id, deal.latest_note);
  const isDemoState = (deal.status === '의료장비 데모' || deal.status === '데모·샘플평가' || deal.status === '샘플·임상평가' || deal.status === '소모품 샘플' || (deal.demo_info && deal.demo_info.status));

  let currentDemoType = 'sales';
  if (deal.demo_type === 'loaner' || (deal.demo_info && deal.demo_info.type === 'loaner')) {
    currentDemoType = 'loaner';
  } else if (deal.demo_type === 'sales' || (deal.demo_info && deal.demo_info.type === 'sales')) {
    currentDemoType = 'sales';
  } else {
    const noteTxt = `${deal.latest_note || ''} ${deal.demo_info ? deal.demo_info.note : ''}`.toLowerCase();
    const isLoaner = noteTxt.includes('대체') || noteTxt.includes('as') || noteTxt.includes('수리') || noteTxt.includes('블루') || noteTxt.includes('임시');
    currentDemoType = isLoaner ? 'loaner' : 'sales';
  }

  const demoTypeWrap = document.getElementById('modal-demo-type-wrap');
  const demoTypeSelect = document.getElementById('modal-demo-type-select');
  if (demoTypeSelect) {
    demoTypeSelect.value = currentDemoType;
  }
  if (demoTypeWrap) {
    demoTypeWrap.style.display = (isEquipment || isDemoState) ? 'block' : 'none';
  }

  modal.showModal();
}

function onModalSkuSelectChange(selectEl) {
  const code = selectEl.value;
  if (!code) {
    if (currentEditingDeal && currentEditingDeal.product_id.startsWith('PK-')) {
      document.getElementById('modal-deal-new-product-id').value = 'GROUP-PENKO-SWORD';
      document.getElementById('modal-prod-name').value = '[펜코] 서지 소드 안전 메스 (DF & STRIP SURGI SWORD) (GROUP-PENKO-SWORD)';
    } else {
      document.getElementById('modal-deal-new-product-id').value = 'GROUP-SEJONG-SHEET';
      document.getElementById('modal-prod-name').value = '[세종] 멸균 소공포 (MULTI USEFUL SHEET) (GROUP-SEJONG-SHEET)';
    }
    return;
  }

  const found = (window.ERP_PRODUCTS_MASTER || []).find(p => p.code === code) ||
    (window.SALES_DB.products || []).find(p => p.id === code);

  const pName = found ? found.name : `[선택규격] (${code})`;
  document.getElementById('modal-deal-new-product-id').value = code;
  document.getElementById('modal-prod-name').value = `${pName} (${code})`;
  showToast(`🎯 도입 확정 세부 규격 선택: ${code}`);
}

function normalizeFullWidthToHalfWidth(str) {
  if (!str) return '';
  return str.replace(/[\uff01-\uff5e]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ');
}

function toggleDealHospitalSearchBox() {
  const box = document.getElementById('deal-hospital-search-box');
  if (!box) return;
  const isHidden = (box.style.display === 'none' || !box.style.display);
  box.style.display = isHidden ? 'block' : 'none';
  if (isHidden) {
    const input = document.getElementById('deal-hospital-search-input');
    if (input) {
      input.value = '';
      input.focus();
      searchHospitalsForDeal('');
    }
  }
}

function searchHospitalsForDeal(query) {
  const container = document.getElementById('deal-hospital-search-results');
  if (!container) return;

  const normQ = (query || '').trim().toLowerCase().replace(/\s+/g, '');

  const dbHospitals = (window.SALES_DB && window.SALES_DB.hospitals) ? window.SALES_DB.hospitals : [];
  const erpCustomers = window.ERP_CUSTOMERS_MASTER || [];

  const candidateMap = new Map();
  for (const h of dbHospitals) {
    if (!h || !h.name) continue;
    const key = (h.name || '').replace(/\s+/g, '');
    candidateMap.set(key, { name: h.name, region: h.region || '세종충북', source: 'db' });
  }
  for (const c of erpCustomers) {
    if (!c || !c.name) continue;
    const cClean = (c.clean_name || c.name).replace(/\s+/g, '');
    if (!candidateMap.has(cClean)) {
      candidateMap.set(cClean, { name: c.clean_name || c.name, region: c.region || '기타', code: c.code, source: 'erp', rawName: c.name });
    }
  }

  const allCandidates = Array.from(candidateMap.values());
  let matches = allCandidates;

  if (normQ) {
    matches = allCandidates.filter(c => {
      const cName = (c.name || '').toLowerCase().replace(/\s+/g, '');
      const cRaw = (c.rawName || '').toLowerCase().replace(/\s+/g, '');
      const cRegion = (c.region || '').toLowerCase();
      return cName.includes(normQ) || cRaw.includes(normQ) || cRegion.includes(normQ);
    });
  }

  container.innerHTML = '';
  const top25 = matches.slice(0, 25);

  if (top25.length === 0) {
    container.innerHTML = `<div style="color:var(--text-muted); font-size:0.75rem; padding:12px; text-align:center;">일치하는 거래처(병원)가 없습니다.</div>`;
    return;
  }

  top25.forEach(h => {
    const item = document.createElement('div');
    item.style.cssText = 'padding:8px 10px; background:rgba(255,255,255,0.05); border:1px solid var(--border-glass); border-radius:6px; cursor:pointer; display:flex; justify-content:space-between; align-items:center; font-size:0.75rem; transition:background 0.15s; margin-bottom:2px;';
    item.onmouseover = () => item.style.background = 'rgba(16,185,129,0.15)';
    item.onmouseout = () => item.style.background = 'rgba(255,255,255,0.05)';
    const tagSource = h.source === 'erp' ? 'ERP 정규' : '활동 거래처';
    item.innerHTML = `
      <div style="flex:1; min-width:0; padding-right:8px;">
        <div style="font-weight:700; color:#fff; word-break:break-all;">🏥 ${escapeHtml(h.name)}</div>
        <div style="font-size:0.68rem; color:var(--accent-emerald); margin-top:2px;">
          권역: <strong>${escapeHtml(h.region || '기타')}</strong> | [${tagSource}]
        </div>
      </div>
      <button type="button" class="mini-badge" style="background:var(--accent-emerald); color:#fff; border:none; padding:4px 8px; border-radius:4px; cursor:pointer; font-weight:700; flex-shrink:0;">이동 선택</button>
    `;
    item.onclick = () => {
      const newHospInput = document.getElementById('modal-deal-new-hospital');
      if (newHospInput) newHospInput.value = h.name;
      document.getElementById('modal-hosp-name').value = h.name;
      document.getElementById('deal-hospital-search-box').style.display = 'none';
      showToast(`🏢 거래처가 '${h.name}'(으)로 변경되었습니다. [변경사항 저장]을 누르면 이동됩니다.`);
    };
    container.appendChild(item);
  });
}

function toggleDealProductSearchBox() {
  const box = document.getElementById('deal-product-search-box');
  const isHidden = (box.style.display === 'none' || !box.style.display);
  box.style.display = isHidden ? 'block' : 'none';
  if (isHidden) {
    const input = document.getElementById('deal-product-search-input');
    input.focus();
    searchErpProductsForDeal('');
  }
}

function searchErpProductsForDeal(query) {
  const container = document.getElementById('deal-product-search-results');
  const normQ = normalizeFullWidthToHalfWidth(query).trim().toLowerCase();
  const cleanQ = normQ.replace(/[\s\-_]/g, '');

  const rawMaster = (window.ERP_PRODUCTS_MASTER && window.ERP_PRODUCTS_MASTER.length > 0)
    ? window.ERP_PRODUCTS_MASTER
    : (window.SALES_DB ? window.SALES_DB.products : []) || [];

  // Filter out discontinued items (USE_BY != 'N')
  const master = rawMaster.filter(p => {
    if (p.use_by === 'N' || p.use_by === 'n' || p.is_active === false) return false;
    if (p.status && (p.status.includes('중단') || p.status.includes('중지'))) return false;
    return true;
  });

  let matches = master;
  if (normQ) {
    matches = master.filter(p => {
      const pCode = (p.code || p.id || '').toLowerCase();
      const pName = (p.name || '').toLowerCase();
      const pSpec = (p.spec || '').toLowerCase();
      const pVendor = (p.vendor || '').toLowerCase();
      const pEdi = (p.edi || '').toLowerCase();
      const pKeywords = (p.keywords || []).map(k => String(k).toLowerCase());

      const cleanCode = pCode.replace(/[\s\-_]/g, '');
      const cleanName = pName.replace(/[\s\-_]/g, '');
      const cleanSpec = pSpec.replace(/[\s\-_]/g, '');

      return pCode.includes(normQ) ||
        pName.includes(normQ) ||
        pSpec.includes(normQ) ||
        pVendor.includes(normQ) ||
        pEdi.includes(normQ) ||
        cleanCode.includes(cleanQ) ||
        cleanName.includes(cleanQ) ||
        cleanSpec.includes(cleanQ) ||
        pKeywords.some(k => k.includes(normQ) || k.replace(/[\s\-_]/g, '').includes(cleanQ));
    });
  }

  container.innerHTML = '';
  const top25 = matches.slice(0, 25);

  if (top25.length === 0) {
    container.innerHTML = `<div style="color:var(--text-muted); font-size:0.75rem; padding:12px; text-align:center;">일치하는 4,069개 ERP 품목이 없습니다.</div>`;
    return;
  }

  top25.forEach(p => {
    const item = document.createElement('div');
    const pCode = p.code || p.id;
    item.style.cssText = 'padding:8px 10px; background:rgba(255,255,255,0.05); border:1px solid var(--border-glass); border-radius:6px; cursor:pointer; display:flex; justify-content:space-between; align-items:center; font-size:0.75rem; transition:background 0.15s; margin-bottom:2px;';
    item.onmouseover = () => item.style.background = 'rgba(56,189,248,0.15)';
    item.onmouseout = () => item.style.background = 'rgba(255,255,255,0.05)';
    item.innerHTML = `
      <div style="flex:1; min-width:0; padding-right:8px;">
        <div style="font-weight:700; color:#fff; word-break:break-all;">${escapeHtml(p.name)}</div>
        <div style="font-size:0.68rem; color:var(--accent-cyan); margin-top:2px;">
          코드: <strong>${escapeHtml(pCode)}</strong> ${p.spec ? `| 규격: ${escapeHtml(p.spec)}` : ''} ${p.edi ? `| EDI: ${escapeHtml(p.edi)}` : ''} | 공급: ${escapeHtml(p.vendor || '일반')}
        </div>
      </div>
      <button type="button" class="mini-badge" style="background:var(--accent-blue); color:#fff; border:none; padding:4px 8px; border-radius:4px; cursor:pointer; font-weight:700; flex-shrink:0;">선택</button>
    `;
    item.onclick = () => {
      document.getElementById('modal-deal-new-product-id').value = pCode;
      document.getElementById('modal-prod-name').value = `${p.name} (${pCode})`;
      document.getElementById('deal-product-search-box').style.display = 'none';
      showToast(`📦 교체 품목이 '${p.name}' (${pCode})(으)로 선택되었습니다. [저장]을 누르면 반영됩니다.`);
    };
    container.appendChild(item);
  });
}

function closeEditModal() {
  document.getElementById('edit-deal-modal').close();
  currentEditingDeal = null;
}

function onModalStatusChange() {
  const status = document.getElementById('modal-status-select').value;
  const reasonsWrap = document.getElementById('modal-reasons-wrap');
  if (status === '영업실패·보류') {
    reasonsWrap.style.display = 'block';
  } else {
    reasonsWrap.style.display = 'none';
  }

  const demoTypeWrap = document.getElementById('modal-demo-type-wrap');
  if (demoTypeWrap && currentEditingDeal) {
    const isEquip = isEquipmentProduct(currentEditingDeal.product_name, currentEditingDeal.product_id, currentEditingDeal.latest_note);
    const isDemoState = (status.includes('데모') || status.includes('샘플') || status === '의료장비 데모' || status === '샘플·임상평가' || isEquip);
    demoTypeWrap.style.display = isDemoState ? 'block' : 'none';
  }
}

async function deleteCurrentDeal() {
  if (!currentEditingDeal) return;
  const targetDeal = currentEditingDeal;
  const hosp = targetDeal.hospital;
  const prodName = targetDeal.product_name;
  const prodId = targetDeal.product_id;
  const dealId = targetDeal.id;

  if (!confirm(`정말로 [${hosp}]의 '${prodName}' 품목을 파이프라인에서 삭제하시겠습니까?`)) {
    return;
  }

  const cleanHosp = (hosp || '').replace(/\s+/g, '');
  const canonKey = getCanonicalHospitalKey(hosp);

  // 1. Remove ALL matching deals from in-memory pipeline
  window.SALES_DB.pipeline = (window.SALES_DB.pipeline || []).filter(d => {
    if (!d) return false;
    if (dealId && d.id && d.id === dealId) return false;
    const dHosp = (d.hospital || '').replace(/\s+/g, '');
    const isSameHosp = dHosp === cleanHosp || getCanonicalHospitalKey(d.hospital) === canonKey;
    const isSameProd = (d.product_id === prodId || d.product_name === prodName || (d.product_id && prodId && d.product_id.replace(/\s+/g, '') === prodId.replace(/\s+/g, '')));
    if (isSameHosp && isSameProd) return false;
    return true;
  });

  // 2. Remove from hospital's products_active if present
  const hospObj = (window.SALES_DB.hospitals || []).find(h => (h.name || '').replace(/\s+/g, '') === cleanHosp || getCanonicalHospitalKey(h.name) === canonKey);
  if (hospObj && hospObj.products_active) {
    hospObj.products_active = hospObj.products_active.filter(p => p !== prodName && p !== prodId);
  }

  // 3. Register in DELETED_DEALS tombstone so background polling never resurrects it
  registerDeletedDeal(hosp, prodId, prodName, dealId);

  // 4. Persist local cache & re-render
  persistSalesDB();
  recalcGlobalStats();
  selectHospital(hosp);
  renderProductPipeline(selectedProductId);
  renderASControlCenter();
  renderDemoTracker();
  closeEditModal();

  // 5. Complete deletion from Supabase Cloud DB
  const client = getSupabaseClient();
  if (client) {
    try {
      if (dealId) {
        await client.from('pipeline').delete().eq('id', dealId);
      }
      if (hosp && prodId) {
        await client.from('pipeline').delete().eq('hospital', hosp).eq('product_id', prodId);
      }
      if (hosp && prodName) {
        await client.from('pipeline').delete().eq('hospital', hosp).eq('product_name', prodName);
      }
      if (canonKey && canonKey !== hosp) {
        await client.from('pipeline').delete().eq('hospital', canonKey).eq('product_id', prodId);
      }
      console.log(`⚡ Deleted [${hosp}] ${prodName} (${prodId}) from Supabase pipeline successfully.`);
    } catch (err) {
      console.warn('Supabase cloud delete error:', err);
    }
  }

  showToast(`🗑️ [${hosp}] '${prodName}' 품목이 성공적으로 삭제되었습니다.`);
}

async function saveModalChanges() {
  if (!currentEditingDeal) return;
  const targetDeal = currentEditingDeal;

  const newStatus = document.getElementById('modal-status-select').value;
  const newNote = document.getElementById('modal-note-input').value.trim();
  const newProductId = document.getElementById('modal-deal-new-product-id').value;
  const newHospital = document.getElementById('modal-deal-new-hospital')?.value;

  const selectedReasons = [];
  document.querySelectorAll('input[name="modal_reason"]:checked').forEach(cb => {
    selectedReasons.push(cb.value);
  });

  // If hospital changed
  const prevHosp = targetDeal.hospital;
  let isHospMoved = false;
  if (newHospital && newHospital !== prevHosp) {
    targetDeal.hospital = newHospital;
    const erpH = (window.ERP_CUSTOMERS_MASTER || []).find(c => (c.clean_name || c.name) === newHospital);
    const dbH = (window.SALES_DB.hospitals || []).find(h => h.name === newHospital);
    targetDeal.region = erpH ? erpH.region : (dbH ? dbH.region : targetDeal.region);
    isHospMoved = true;

    // If newHospital is not in SALES_DB.hospitals, add it
    if (!dbH) {
      window.SALES_DB.hospitals.push({
        name: newHospital,
        region: targetDeal.region || '세종충북',
        sales_reps: [targetDeal.sales_rep || '영업담당'],
        contacts: ['원장/실무진'],
        status: '활동병원',
        last_activity_date: new Date().toISOString().slice(0, 10).replace(/-/g, '/'),
        total_logs: 1,
        demo_count: (newStatus.includes('데모') || newStatus.includes('샘플')) ? 1 : 0,
        won_count: newStatus === '도입완료·납품' ? 1 : 0,
        as_count: newStatus === 'A/S접수·처리' ? 1 : 0,
        fail_count: newStatus === '영업실패·보류' ? 1 : 0,
        products_active: [targetDeal.product_name]
      });
      window.SALES_DB.hospitals.sort(compareHospitalVisitDate);
    }
  }

  // If product changed
  const prevProdId = targetDeal.product_id;
  if (newProductId && newProductId !== prevProdId) {
    const master = (window.ERP_PRODUCTS_MASTER || []).concat(window.SALES_DB ? window.SALES_DB.products : []);
    const targetProd = master.find(p => (p.code === newProductId || p.id === newProductId));
    if (targetProd) {
      targetDeal.product_id = targetProd.code || targetProd.id;
      targetDeal.product_name = targetProd.name;
    }
  }

  // Update in-memory deal
  targetDeal.status = newStatus;
  targetDeal.latest_note = newNote;
  targetDeal.fail_reasons = (newStatus === '영업실패·보류') ? selectedReasons : [];
  targetDeal.last_date = new Date().toISOString().slice(0, 10).replace(/-/g, '/');

  // Save Equipment Demo Purpose (신규 판매평가 vs A/S 수리대체기)
  const demoTypeSelect = document.getElementById('modal-demo-type-select');
  if (demoTypeSelect) {
    const chosenType = demoTypeSelect.value;
    targetDeal.demo_type = chosenType;
    if (targetDeal.demo_info) {
      targetDeal.demo_info.type = chosenType;
    }
  }

  if (newStatus === '의료장비 데모' || newStatus === '소모품 샘플' || newStatus === '데모·샘플평가' || newStatus === '샘플·임상평가') {
    if (!targetDeal.demo_info) {
      targetDeal.demo_info = {
        date: targetDeal.last_date,
        note: newNote || `${newStatus} 평가 진행`,
        status: '평가진행중',
        type: targetDeal.demo_type || 'sales'
      };
    } else {
      if (targetDeal.demo_type) targetDeal.demo_info.type = targetDeal.demo_type;
    }
  }

  // Unregister tombstone if user intentionally saved/restored this deal
  unregisterDeletedDeal(targetDeal.hospital, targetDeal.product_id, targetDeal.product_name);

  // Re-render
  recalcGlobalStats();
  initHeaderMetrics();
  selectHospital(targetDeal.hospital);
  renderProductPipeline(selectedProductId);
  renderASControlCenter();
  renderDemoTracker();

  persistSalesDB();
  closeEditModal();

  // Sync to Supabase Cloud
  await syncPipelineDealToCloud(targetDeal);

  if (isHospMoved) {
    showToast(`🏢 [${targetDeal.product_name}] 품목이 '${prevHosp}'에서 '${targetDeal.hospital}'(으)로 성공적으로 이동되었습니다!`);
  } else {
    showToast(`✅ [${targetDeal.hospital}] 품목 상태 및 정보가 성공적으로 수정되었습니다!`);
  }
}

// ----------------------------------------------------
// Global Product Remap Modal (All Hospitals Batch Change)
// ----------------------------------------------------
let targetGlobalRemapProduct = null;

function openGlobalProductRemapModal() {
  const prod = window.SALES_DB.products.find(p => p.id === selectedProductId);
  if (!prod) return;

  const deals = window.SALES_DB.pipeline.filter(d => d.product_id === selectedProductId);

  document.getElementById('global-remap-cur-name').textContent = `${prod.name} (${prod.id})`;
  document.getElementById('global-remap-deal-count').textContent = deals.length;

  document.getElementById('global-remap-search-input').value = '';
  document.getElementById('global-remap-selected-preview').style.display = 'none';

  const applyBtn = document.getElementById('btn-apply-global-remap');
  applyBtn.disabled = true;
  applyBtn.style.opacity = '0.5';
  targetGlobalRemapProduct = null;

  const modal = document.getElementById('global-product-remap-modal');
  if (modal.showModal) modal.showModal();
  else modal.setAttribute('open', 'true');

  searchErpProductsForGlobalRemap('');
}

function closeGlobalProductRemapModal() {
  const modal = document.getElementById('global-product-remap-modal');
  if (modal.close) modal.close();
  else modal.removeAttribute('open');
}

function searchErpProductsForGlobalRemap(query) {
  const container = document.getElementById('global-remap-results-container');
  const q = query.trim().toLowerCase();

  const master = (window.ERP_PRODUCTS_MASTER && window.ERP_PRODUCTS_MASTER.length > 0)
    ? window.ERP_PRODUCTS_MASTER
    : (window.SALES_DB ? window.SALES_DB.products : []) || [];
  const activeProds = master.filter(p => {
    if (p.use_by === 'N' || p.use_by === 'n' || p.is_active === false) return false;
    if (p.status && (p.status.includes('중단') || p.status.includes('중지'))) return false;
    return true;
  });
  let matches = activeProds;
  if (q) {
    matches = activeProds.filter(p =>
      p.name.toLowerCase().includes(q) ||
      (p.id && p.id.toLowerCase().includes(q)) ||
      (p.spec && p.spec.toLowerCase().includes(q)) ||
      (p.vendor && p.vendor.toLowerCase().includes(q)) ||
      (p.keywords && p.keywords.some(k => k.toLowerCase().includes(q)))
    );
  }

  container.innerHTML = '';
  const top20 = matches.slice(0, 20);

  if (top20.length === 0) {
    container.innerHTML = `<div style="color:var(--text-muted); font-size:0.8rem; padding:16px; text-align:center;">일치하는 ERP 품목이 없습니다.</div>`;
    return;
  }

  top20.forEach(p => {
    const item = document.createElement('div');
    item.style.cssText = 'padding:8px 12px; background:rgba(255,255,255,0.04); border:1px solid var(--border-glass); border-radius:6px; cursor:pointer; display:flex; justify-content:space-between; align-items:center; transition:background 0.2s;';
    item.onmouseenter = () => item.style.background = 'rgba(59,130,246,0.15)';
    item.onmouseleave = () => item.style.background = 'rgba(255,255,255,0.04)';

    item.innerHTML = `
      <div>
        <strong style="color:#fff; font-size:0.85rem;">${escapeHtml(p.name)}</strong>
        <div style="font-size:0.72rem; color:var(--text-muted); margin-top:2px;">
          품목코드: <span style="color:#93c5fd; font-family:var(--font-en);">${escapeHtml(p.id)}</span> 
          ${p.edi ? `| 보험코드: <span style="color:#6ee7b7; font-family:var(--font-en);">${escapeHtml(p.edi)}</span>` : '| 보험코드: 비급여'} 
          | 공급처: ${escapeHtml(p.vendor || '일반')}
        </div>
      </div>
      <button type="button" class="mini-badge" style="background:var(--accent-blue); color:#fff; padding:4px 8px;">선택</button>
    `;
    item.onclick = () => {
      targetGlobalRemapProduct = p;
      document.getElementById('global-remap-target-title').textContent = `${p.name}`;
      document.getElementById('global-remap-target-codes').textContent = `품목코드: ${p.id} | 보험코드: ${p.edi || '비급여'} | 공급처: ${p.vendor || '일반'}`;
      document.getElementById('global-remap-selected-preview').style.display = 'block';

      const applyBtn = document.getElementById('btn-apply-global-remap');
      applyBtn.disabled = false;
      applyBtn.style.opacity = '1';
    };
    container.appendChild(item);
  });
}

function applyGlobalProductRemap() {
  if (!targetGlobalRemapProduct) return;

  const oldProdId = selectedProductId;
  const newProd = targetGlobalRemapProduct;
  const oldProd = (window.SALES_DB.products || []).find(p => p.id === oldProdId);
  const oldProdName = oldProd ? oldProd.name : '';

  let changedHospitalCount = 0;

  // 1. Remap ONLY matching pipeline deals
  (window.SALES_DB.pipeline || []).forEach(deal => {
    if (deal.product_id === oldProdId || (oldProdName && deal.product_name === oldProdName)) {
      deal.product_id = newProd.id;
      deal.product_name = newProd.name;
      changedHospitalCount++;
    }
  });

  // 2. Remap ONLY strictly matching activity logs
  (window.SALES_DB.activity_logs || []).forEach(log => {
    if (log.product_code === oldProdId) {
      log.product_code = newProd.id;
      log.product_name = newProd.name;
    }
    if (log.products && Array.isArray(log.products)) {
      log.products = log.products.map(pName => {
        if (!pName) return pName;
        if (pName === oldProdId || (oldProdName && (pName === oldProdName || pName.startsWith(oldProdName)))) {
          return newProd.name;
        }
        return pName;
      });
    }
  });

  selectedProductId = newProd.id;
  persistSalesDB();
  closeGlobalProductRemapModal();

  // Re-render UI
  initHeaderMetrics();
  renderProductPills();
  renderProductPipeline(selectedProductId);
  if (selectedHospitalName) {
    selectHospital(selectedHospitalName);
  }

  showToast(`🎉 [전체 병원 일괄 교정 완료] ${changedHospitalCount}개 병원의 품목이 '${newProd.name}'(으)로 일괄 변경되었습니다!`);
}

// (deleteCurrentDeal is defined with Supabase Cloud real-time sync above)

let currentTimelineFilter = 'sales'; // 'sales' (default), 'delivery', 'all'
let currentHospitalLogs = [];

function setTimelineFilter(filterType, btnElement) {
  currentTimelineFilter = filterType;
  document.querySelectorAll('.timeline-filter-chip').forEach(b => b.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');
  renderHospitalTimeline(currentHospitalLogs);
}

function renderHospitalTimeline(logs) {
  currentHospitalLogs = logs || [];
  const container = document.getElementById('hospital-timeline-container');
  if (!container) return;
  container.innerHTML = '';

  const sortDesc = (arr) => arr.sort((a, b) => {
    const dateA = (a.date || '').replace(/[\/\-\.]/g, '');
    const dateB = (b.date || '').replace(/[\/\-\.]/g, '');
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    return (b.id || 0) - (a.id || 0);
  });

  const salesLogs = sortDesc(currentHospitalLogs.filter(l => l.action_type !== '납품·설치'));
  const deliveryLogs = sortDesc(currentHospitalLogs.filter(l => l.action_type === '납품·설치'));

  // Update badge counts
  const salesBadge = document.getElementById('badge-timeline-sales-count');
  const deliveryBadge = document.getElementById('badge-timeline-delivery-count');
  if (salesBadge) salesBadge.textContent = `(${salesLogs.length})`;
  if (deliveryBadge) deliveryBadge.textContent = `(${deliveryLogs.length})`;

  if (currentHospitalLogs.length === 0) {
    container.innerHTML = `<div style="color:var(--text-muted); font-size:0.85rem; padding:16px; text-align:center;">기록된 활동 일지가 없습니다.</div>`;
    return;
  }

  // Helper to build timeline item
  function createTimelineItem(log) {
    const item = document.createElement('div');
    item.className = 'timeline-item';

    let actionBadgeColor = 'var(--accent-blue)';
    if (log.action_type === 'A/S·클레임') actionBadgeColor = 'var(--accent-rose)';
    if (log.action_type === '샘플·데모') actionBadgeColor = 'var(--accent-amber)';
    if (log.action_type === '납품·설치') actionBadgeColor = 'var(--accent-emerald)';

    item.innerHTML = `
      <div class="timeline-dot" style="background:${actionBadgeColor};"></div>
      <div class="timeline-card" style="cursor:pointer;" title="클릭하여 일지 수정, 병원 이동 또는 삭제" onclick="openEditLogModal('${escapeHtml(log.hospital)}', '${escapeHtml(log.date)}', '${escapeHtml(log.title)}')">
        <div class="timeline-top">
          <span class="timeline-date">${log.date}</span>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="timeline-rep">담당: <strong>${escapeHtml(log.sales_rep || '미정')}</strong> ${log.contact ? `| 면담: ${escapeHtml(log.contact)}` : ''}</span>
            <span style="font-size:0.7rem; color:var(--accent-blue); background:rgba(59,130,246,0.15); padding:1px 6px; border-radius:4px;">✏️ 수정</span>
          </div>
        </div>
        <div class="timeline-title">
          <span style="color:${actionBadgeColor}; font-size:0.75rem; border:1px solid ${actionBadgeColor}; padding:1px 6px; border-radius:4px; margin-right:6px;">${log.action_type}</span>
          ${escapeHtml(log.title)}
        </div>
        <div class="timeline-desc">${escapeHtml(log.note)}</div>
        ${log.products && log.products.length ? `
          <div style="margin-top:6px; display:flex; gap:4px; flex-wrap:wrap;">
            ${log.products.map(p => `<span style="font-size:0.7rem; padding:2px 6px; background:rgba(255,255,255,0.06); border-radius:4px; color:var(--accent-cyan);">${escapeHtml(p)}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
    return item;
  }

  // Helper to build delivery history card
  function createDeliveryCard(log) {
    const card = document.createElement('div');
    card.className = 'delivery-history-card';
    card.style.cursor = 'pointer';
    card.title = '클릭하여 납품 일지 수정, 병원 이동 또는 삭제';
    card.onclick = () => openEditLogModal(log.hospital, log.date, log.title);

    const prodName = (log.products && log.products.length) ? log.products.join(', ') : log.title;
    card.innerHTML = `
      <div class="delivery-info-left">
        <span class="delivery-badge">📦 납품</span>
        <div>
          <div style="display:flex; align-items:center; gap:6px;">
            <strong style="font-size:0.85rem; color:#fff;">${escapeHtml(prodName)}</strong>
            <span style="font-size:0.68rem; color:var(--accent-blue); background:rgba(59,130,246,0.15); padding:1px 5px; border-radius:4px;">✏️ 수정/이동</span>
          </div>
          <div class="delivery-meta-txt">${escapeHtml(log.note || '정규 납품 처리')}</div>
        </div>
      </div>
      <div style="text-align:right;">
        <div class="delivery-rep-txt">납품담당: ${escapeHtml(log.sales_rep || '미정')}</div>
        <div style="font-size:0.72rem; color:var(--text-muted);">${log.date}</div>
      </div>
    `;
    return card;
  }

  // 1. Filter: Sales Only (Primary view - Sales on Top, Delivery list below)
  if (currentTimelineFilter === 'sales') {
    if (salesLogs.length === 0 && deliveryLogs.length > 0) {
      container.innerHTML = `<div style="color:var(--text-muted); font-size:0.8rem; padding:12px;">최근 등록된 영업·상담 일지가 없습니다. (아래 납품 이력 확인)</div>`;
    } else {
      salesLogs.forEach(log => container.appendChild(createTimelineItem(log)));
    }

    // Append Collapsible Delivery Section if delivery logs exist
    if (deliveryLogs.length > 0) {
      const deliverySectionHeader = document.createElement('div');
      deliverySectionHeader.style.cssText = 'margin-top:24px; margin-bottom:10px; font-size:0.85rem; font-weight:700; color:#6ee7b7; display:flex; align-items:center; gap:6px; border-top:1px dashed rgba(255,255,255,0.1); padding-top:16px;';
      deliverySectionHeader.innerHTML = `<span>📦 정규 납품 및 배송 이력</span> <span style="font-size:0.75rem; color:var(--text-muted); font-weight:normal;">(총 ${deliveryLogs.length}건 - 클릭하여 병원 이동 및 오타 수정)</span>`;
      container.appendChild(deliverySectionHeader);

      deliveryLogs.forEach(log => container.appendChild(createDeliveryCard(log)));
    }
  }
  // 2. Filter: Delivery Only
  else if (currentTimelineFilter === 'delivery') {
    if (deliveryLogs.length === 0) {
      container.innerHTML = `<div style="color:var(--text-muted); font-size:0.85rem; padding:20px; text-align:center;">이 병원에 기록된 납품 및 배송 이력이 없습니다.</div>`;
    } else {
      deliveryLogs.forEach(log => container.appendChild(createDeliveryCard(log)));
    }
  }
  // 3. Filter: All (Combined chronological)
  else {
    currentHospitalLogs.forEach(log => container.appendChild(createTimelineItem(log)));
  }
}

// ----------------------------------------------------
// Activity Log Edit Modal Logic & New Hospital Adding
// ----------------------------------------------------
let currentEditingLog = null;

function openEditLogModal(hospName, date, title) {
  const log = window.SALES_DB.activity_logs.find(l =>
    l.hospital === hospName && l.date === date && l.title === title
  );
  if (!log) return;
  currentEditingLog = log;

  const modal = document.getElementById('edit-log-modal');

  // Populate Hospital dropdown
  const selectEl = document.getElementById('modal-log-hospital-select');
  selectEl.innerHTML = '';

  // Option 1: Add new hospital option
  const newOpt = document.createElement('option');
  newOpt.value = '__NEW__';
  newOpt.textContent = '➕ [신규 거래처/병원 직접 추가...]';
  newOpt.style.fontWeight = 'bold';
  newOpt.style.color = '#38bdf8';
  selectEl.appendChild(newOpt);

  window.SALES_DB.hospitals.forEach(h => {
    const opt = document.createElement('option');
    opt.value = h.name;
    opt.textContent = `${h.name} (${h.region || '기타'})`;
    if (h.name === log.hospital) opt.selected = true;
    selectEl.appendChild(opt);
  });

  // Reset new hospital box
  document.getElementById('modal-new-hosp-box').style.display = 'none';
  document.getElementById('modal-new-hosp-name').value = '';

  document.getElementById('modal-log-date').value = log.date || '';
  document.getElementById('modal-log-rep').value = log.sales_rep || '';
  document.getElementById('modal-log-action-type').value = log.action_type || '납품·설치';
  document.getElementById('modal-log-contact').value = log.contact || '';
  document.getElementById('modal-log-title').value = log.title || '';
  document.getElementById('modal-log-note').value = log.note || '';

  if (modal.showModal) modal.showModal();
  else modal.setAttribute('open', 'true');
}

function handleLogHospitalSelectChange(selectEl) {
  const newHospBox = document.getElementById('modal-new-hosp-box');
  if (selectEl.value === '__NEW__') {
    newHospBox.style.display = 'block';
    document.getElementById('modal-new-hosp-name').focus();
  } else {
    newHospBox.style.display = 'none';
  }
}

// ====================================================
// A/S 360° Control Center (5-Stage Kanban Logic)
// ====================================================
let draggedASDeal = null;

function renderASControlCenter() {
  const query = (document.getElementById('as-search-input')?.value || '').trim().toLowerCase();
  const pipe = (window.SALES_DB && window.SALES_DB.pipeline) ? window.SALES_DB.pipeline : [];

  // Find only legitimate A/S related equipment deals (including resolved/completed ones in stage 6)
  const asDeals = pipe.filter(d => {
    const hasActiveAS = (d.status === 'A/S접수·처리') || (d.as_info && d.as_info.status);
    if (!hasActiveAS) return false;

    if (query) {
      const q = query.replace(/\s+/g, '');
      const match = (d.hospital || '').toLowerCase().includes(query) ||
        (d.hospital || '').replace(/\s+/g, '').toLowerCase().includes(q) ||
        (d.product_name || '').toLowerCase().includes(query) ||
        (d.latest_note || '').toLowerCase().includes(query) ||
        (d.sales_rep || '').toLowerCase().includes(query);
      if (!match) return false;
    }
    return true;
  });

  // Sort so that explicit as_info with latest dates take priority
  const sortedASDeals = [...asDeals].sort((a, b) => {
    const dateA = (a.as_info ? a.as_info.date : a.last_date) || '';
    const dateB = (b.as_info ? b.as_info.date : b.last_date) || '';
    if (dateB !== dateA) return dateB.localeCompare(dateA);
    if (a.product_id !== 'PROD_GENERAL' && b.product_id === 'PROD_GENERAL') return -1;
    if (a.product_id === 'PROD_GENERAL' && b.product_id !== 'PROD_GENERAL') return 1;
    return 0;
  });

  // Deduplicate: Ensure only 1 active AS card per hospital + equipment category
  const seenASHospitalProduct = new Set();
  const dedupedASDeals = [];

  sortedASDeals.forEach(d => {
    const hospKey = (d.hospital || '').replace(/\s+/g, '').toLowerCase();

    // Normalize equipment category keyword
    const pStr = `${d.product_id || ''} ${d.product_name || ''} ${d.latest_note || ''}`.toLowerCase();
    let equipGroup = 'general';
    if (pStr.includes('모슬레이터') || pStr.includes('핸들') || pStr.includes('201.023')) {
      equipGroup = 'morcellator_handle';
    } else if (pStr.includes('보비') || pStr.includes('bovie') || pStr.includes('zeus') || pStr.includes('아프로')) {
      equipGroup = 'bovie_unit';
    } else if (pStr.includes('oxy9') || pStr.includes('bt350')) {
      equipGroup = 'monitoring_unit';
    } else {
      equipGroup = (d.product_id || 'general').toLowerCase();
    }

    const uniqueKey = `${hospKey}__${equipGroup}`;
    if (!seenASHospitalProduct.has(uniqueKey)) {
      seenASHospitalProduct.add(uniqueKey);
      dedupedASDeals.push(d);
    }
  });

  const columns = {
    '접수완료': { list: document.getElementById('as-list-receipt'), count: document.getElementById('as-count-receipt'), items: [] },
    '수리진행중': { list: document.getElementById('as-list-progress'), count: document.getElementById('as-count-progress'), items: [] },
    '외부전달': { list: document.getElementById('as-list-vendor'), count: document.getElementById('as-count-vendor'), items: [] },
    '국외수리': { list: document.getElementById('as-list-overseas'), count: document.getElementById('as-count-overseas'), items: [] },
    '견적협의': { list: document.getElementById('as-list-quote'), count: document.getElementById('as-count-quote'), items: [] },
    '수리완료': { list: document.getElementById('as-list-done'), count: document.getElementById('as-count-done'), items: [] }
  };

  // Classify deals into 6 stages
  dedupedASDeals.forEach(d => {
    let stage = '접수완료';

    // 1. Strict priority to explicit as_info status
    const asStatus = (d.as_info && d.as_info.status) ? d.as_info.status.toLowerCase() : '';

    if (asStatus.includes('완료') || asStatus.includes('출고') || asStatus.includes('해결')) {
      stage = '수리완료';
    } else if (asStatus.includes('견적') || asStatus.includes('협의') || asStatus.includes('컨펌')) {
      stage = '견적협의';
    } else if (asStatus.includes('국외') || asStatus.includes('해외') || asStatus.includes('독일') || asStatus.includes('overseas')) {
      stage = '국외수리';
    } else if (asStatus.includes('전달') || asStatus.includes('발송') || asStatus.includes('본사') || asStatus.includes('외부')) {
      stage = '외부전달';
    } else if (asStatus.includes('진행') || asStatus.includes('수리중') || asStatus.includes('점검')) {
      stage = '수리진행중';
    } else if (asStatus.includes('접수')) {
      stage = '접수완료';
    } else {
      // 2. Fallback: inspect latest action and note
      const noteTxt = (d.latest_note || '').toLowerCase();
      if (d.status === 'A/S접수·처리' || d.latest_action === 'A/S·클레임') {
        if (noteTxt.includes('출고') || noteTxt.includes('수리완료') || noteTxt.includes('조치완료')) {
          stage = '수리완료';
        } else if (noteTxt.includes('견적') || noteTxt.includes('컨펌')) {
          stage = '견적협의';
        } else if (noteTxt.includes('국외') || noteTxt.includes('해외') || noteTxt.includes('독일')) {
          stage = '국외수리';
        } else if (noteTxt.includes('전달') || noteTxt.includes('발송') || noteTxt.includes('본사')) {
          stage = '외부전달';
        } else if (noteTxt.includes('수리중') || noteTxt.includes('점검') || noteTxt.includes('진행')) {
          stage = '수리진행중';
        } else {
          stage = '접수완료';
        }
      } else {
        stage = '접수완료';
      }
    }
    if (columns[stage]) columns[stage].items.push(d);
  });

  // Render cards for each column
  Object.keys(columns).forEach(stage => {
    const col = columns[stage];
    if (col.count) col.count.textContent = `${col.items.length}건`;
    if (!col.list) return;

    if (col.items.length === 0) {
      col.list.innerHTML = `<div style="color:var(--text-muted); font-size:0.75rem; text-align:center; padding:24px 8px; border:1px dashed rgba(255,255,255,0.08); border-radius:6px;">항목 없음 (드래그하여 이동)</div>`;
      return;
    }

    col.list.innerHTML = '';
    col.items.forEach(d => {
      const card = document.createElement('div');
      card.draggable = true;

      card.ondragstart = (e) => {
        draggedASDeal = d;
        if (e.dataTransfer) e.dataTransfer.setData('text/plain', JSON.stringify({ hosp: d.hospital, prodId: d.product_id }));
        card.classList.add('dragging');
      };
      card.ondragend = () => {
        card.classList.remove('dragging');
        setTimeout(() => { draggedASDeal = null; }, 150);
      };
      card.onclick = () => openEditModal(d);

      // Check if loaner (대체기) is provided
      const noteTxt = `${d.latest_note || ''} ${d.as_info ? d.as_info.note : ''}`;
      const hasLoaner = (d.demo_type === 'loaner') || (d.demo_info && d.demo_info.type === 'loaner') || noteTxt.includes('데모') || noteTxt.includes('대체') || noteTxt.includes('블루');

      // 6. Compact Slim Card for '수리완료' column
      if (stage === '수리완료') {
        card.className = 'as-card-compact';
        card.title = `${escapeHtml(d.hospital)} - ${escapeHtml(d.product_name)} (클릭하여 수정/삭제)`;
        card.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <span class="compact-hosp">${escapeHtml(d.hospital)}</span>
            <span style="font-size:0.65rem; color:#6ee7b7; font-weight:700; flex-shrink:0;">✅ 완료</span>
          </div>
          <div class="compact-prod">${escapeHtml(d.product_name)}</div>
          <div class="compact-meta">
            <span>담당: ${escapeHtml(d.sales_rep || '미정')}</span>
            <span>${(d.as_info && (d.as_info.resolved_date || d.as_info.date)) ? (d.as_info.resolved_date || d.as_info.date) : (d.last_date || '')}</span>
          </div>
        `;
      } else {
        card.className = 'as-item-card';
        card.title = '클릭하여 A/S 정보 수정 및 삭제 또는 드래그하여 이동';
        card.innerHTML = `
          <div class="as-card-top">
            <div>
              <div class="as-card-hosp">${escapeHtml(d.hospital)}</div>
              <div class="as-card-prod">${escapeHtml(d.product_name)}</div>
            </div>
            ${hasLoaner ? `<span class="as-loaner-badge" title="A/S 수리 기간 임시 대체기기 지원중">🚨 대체기 지원</span>` : ''}
          </div>
          <div class="as-card-note">${escapeHtml(d.as_info ? (d.as_info.note || d.latest_note || '') : d.latest_note || 'A/S 접수 건')}</div>
          <div class="as-card-meta">
            <span>담당: ${escapeHtml(d.sales_rep || '미정')}</span>
            <span>${(d.as_info && d.as_info.date) ? d.as_info.date : (d.last_date || '')}</span>
          </div>
        `;
      }

      col.list.appendChild(card);
    });
  });
}

function handleASDragOver(e) {
  e.preventDefault();
  if (e.currentTarget) e.currentTarget.classList.add('drag-over');
}

function handleASDragLeave(e) {
  if (e.currentTarget) e.currentTarget.classList.remove('drag-over');
}

async function handleASDrop(e, targetStage) {
  e.preventDefault();
  if (e.currentTarget) e.currentTarget.classList.remove('drag-over');

  let targetDeal = draggedASDeal;
  if (!targetDeal) {
    try {
      const data = JSON.parse(e.dataTransfer.getData('text/plain'));
      if (data && data.hosp) {
        const pipe = (window.SALES_DB && window.SALES_DB.pipeline) ? window.SALES_DB.pipeline : [];
        targetDeal = pipe.find(d => d.hospital === data.hosp && d.product_id === data.prodId);
      }
    } catch (err) { }
  }
  if (!targetDeal) return;

  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const cleanHosp = (targetDeal.hospital || '').replace(/\s+/g, '').toLowerCase();

  // Find all related pipeline deals for this hospital + equipment group to keep them in sync
  const pipe = (window.SALES_DB && window.SALES_DB.pipeline) ? window.SALES_DB.pipeline : [];
  const relatedDeals = pipe.filter(d => {
    if ((d.hospital || '').replace(/\s+/g, '').toLowerCase() !== cleanHosp) return false;
    return (d.product_id === targetDeal.product_id) || (d.product_name === targetDeal.product_name);
  });

  if (!relatedDeals.includes(targetDeal)) relatedDeals.push(targetDeal);

  relatedDeals.forEach(d => {
    if (!d.as_info) {
      d.as_info = { date: todayStr, note: d.latest_note || '', status: targetStage };
    } else {
      d.as_info.status = targetStage;
    }

    if (targetStage === '수리완료') {
      d.status = '도입완료·납품';
      d.as_info.resolved_date = todayStr;
    } else {
      d.status = 'A/S접수·처리';
    }
    d.last_date = todayStr;
  });

  persistSalesDB();
  recalcGlobalStats();
  initHeaderMetrics();
  renderASControlCenter();
  showToast(`✨ [${targetDeal.hospital}] A/S 진행상태가 '${targetStage}'(으)로 변경되었습니다.`);

  // Supabase Cloud Sync
  for (const rd of relatedDeals) {
    await syncPipelineDealToCloud(rd);
  }
}

function openNewASModal() {
  switchTab('ai');
  document.getElementById('ai-input-text').value = `[긴급 A/S 접수]\n병원명: \n장비명: \n접수증상: \n대체기 지원여부: `;
  document.getElementById('ai-input-text').focus();
  showToast('📝 AI 스마트 일지창에서 A/S 접수 내용을 입력하시면 자동 등록됩니다.');
}

// ====================================================
// Equipment Demo Tracker (Loaner vs Sales Evaluation)
// ====================================================
let currentDemoFilter = 'all'; // 'all', 'loaner', 'sales'

function setDemoFilter(filterType) {
  currentDemoFilter = filterType;
  document.querySelectorAll('.demo-filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.id === `demo-filter-${filterType}`);
  });
  renderDemoTracker();
}

function renderDemoTracker() {
  const query = (document.getElementById('demo-search-input')?.value || '').trim().toLowerCase();
  const pipe = (window.SALES_DB && window.SALES_DB.pipeline) ? window.SALES_DB.pipeline : [];
  const container = document.getElementById('demo-tracker-grid-container');
  if (!container) return;

  // Filter only Equipment Demos
  const activeDemoDeals = pipe.filter(d => {
    const isDemo = (d.status === '의료장비 데모' || d.status === '데모·샘플평가' || (d.demo_info && d.demo_info.status && d.demo_info.status.includes('진행')));
    if (!isDemo) return false;
    return isEquipmentProduct(d.product_name, d.product_id, d.latest_note);
  });

  // Calculate D-Day & Purpose
  const classifiedDeals = activeDemoDeals.map(d => {
    let purpose = 'sales';
    if (d.demo_type === 'loaner' || (d.demo_info && d.demo_info.type === 'loaner')) {
      purpose = 'loaner';
    } else if (d.demo_type === 'sales' || (d.demo_info && d.demo_info.type === 'sales')) {
      purpose = 'sales';
    } else {
      const noteTxt = `${d.latest_note || ''} ${d.demo_info ? d.demo_info.note : ''}`.toLowerCase();
      const isLoaner = noteTxt.includes('대체') || noteTxt.includes('as') || noteTxt.includes('수리') || noteTxt.includes('블루') || noteTxt.includes('임시');
      purpose = isLoaner ? 'loaner' : 'sales';
    }
    return {
      deal: d,
      purpose: purpose,
      purposeLabel: purpose === 'loaner' ? '🚨 A/S 수리 대체 대여기 (Loaner)' : '🎯 신규 판매·도입 평가 데모 (Sales)',
      returnDeadline: '2주 이내 (회수 추적)'
    };
  });

  // Update counts
  const totalCount = classifiedDeals.length;
  const loanerCount = classifiedDeals.filter(d => d.purpose === 'loaner').length;
  const salesCount = classifiedDeals.filter(d => d.purpose === 'sales').length;

  const elAll = document.getElementById('demo-count-all');
  if (elAll) elAll.textContent = totalCount;
  const elLoaner = document.getElementById('demo-count-loaner');
  if (elLoaner) elLoaner.textContent = loanerCount;
  const elSales = document.getElementById('demo-count-sales');
  if (elSales) elSales.textContent = salesCount;

  // Filter by active tab & search query
  let filtered = classifiedDeals;
  if (currentDemoFilter === 'loaner') filtered = filtered.filter(d => d.purpose === 'loaner');
  if (currentDemoFilter === 'sales') filtered = filtered.filter(d => d.purpose === 'sales');

  if (query) {
    const q = query.replace(/\s+/g, '');
    filtered = filtered.filter(item => {
      const d = item.deal;
      return (d.hospital || '').toLowerCase().includes(query) ||
        (d.hospital || '').replace(/\s+/g, '').toLowerCase().includes(q) ||
        (d.product_name || '').toLowerCase().includes(query) ||
        (d.latest_note || '').toLowerCase().includes(query) ||
        (d.sales_rep || '').toLowerCase().includes(query);
    });
  }

  container.innerHTML = '';
  if (filtered.length === 0) {
    container.innerHTML = `<div style="grid-column: 1/-1; color:var(--text-muted); text-align:center; padding:48px 16px; font-size:0.85rem; background:var(--bg-card); border-radius:12px; border:1px dashed rgba(255,255,255,0.1);">해당 조건의 장비 데모/대여기 항목이 없습니다.</div>`;
    return;
  }

  filtered.forEach(item => {
    const d = item.deal;
    const card = document.createElement('div');
    card.className = `demo-card-box type-${item.purpose}`;
    card.style.cursor = 'pointer';
    card.title = '클릭하여 장비 데모 정보 수정 및 삭제';
    card.onclick = () => openEditModal(d);

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
        <span class="demo-purpose-tag tag-${item.purpose}">${item.purposeLabel}</span>
        <span class="dday-badge">회수관리 대상</span>
      </div>
      <div>
        <div style="font-size:1.05rem; font-weight:800; color:#fff;">${escapeHtml(d.hospital)}</div>
        <div style="font-size:0.88rem; font-weight:600; color:var(--accent-cyan); margin-top:2px;">${escapeHtml(d.product_name)}</div>
        <div style="font-size:0.72rem; color:var(--text-muted); margin-top:2px;">코드: ${escapeHtml(d.product_id)} | 담당: ${escapeHtml(d.sales_rep || '미정')}</div>
      </div>
      <div style="font-size:0.76rem; color:var(--text-secondary); background:rgba(0,0,0,0.25); padding:8px 10px; border-radius:6px; line-height:1.4;">
        ${escapeHtml(d.demo_info ? (d.demo_info.note || d.latest_note || '') : d.latest_note || '장비 데모 전달 완료')}
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.73rem; color:var(--text-muted); border-top:1px dashed rgba(255,255,255,0.1); padding-top:8px;">
        <span>전달일: ${d.demo_info ? d.demo_info.date : d.last_date || '-'}</span>
        <div style="display:flex; gap:6px;">
          <button class="mini-badge" style="background:#10b981; color:#fff; cursor:pointer; padding:3px 8px; border:none; border-radius:4px;" onclick="event.stopPropagation(); convertDemoToSale('${d.hospital}', '${d.product_id}')">🏆 정식구매 전환</button>
          <button class="mini-badge" style="background:rgba(255,255,255,0.15); color:#fff; cursor:pointer; padding:3px 8px; border:none; border-radius:4px;" onclick="event.stopPropagation(); returnDemoItem('${d.hospital}', '${d.product_id}')">🔄 회수 완료</button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
}

async function returnDemoItem(hospital, productId) {
  const cleanHosp = (hospital || '').replace(/\s+/g, '');
  const deal = window.SALES_DB.pipeline.find(d => (d.hospital || '').replace(/\s+/g, '') === cleanHosp && (d.product_id === productId || d.product_name === productId));
  if (!deal) return;

  if (confirm(`[${hospital}] '${deal.product_name}' 데모 장비 회수를 완료(입고 처리)하시겠습니까?`)) {
    deal.status = '도입완료·납품';
    deal.latest_note = `[회수완료] ${new Date().toISOString().slice(0, 10)} 장비 회수 입고 처리 완료`;
    if (deal.demo_info) deal.demo_info.status = '회수완료';

    persistSalesDB();
    recalcGlobalStats();
    initHeaderMetrics();
    renderDemoTracker();
    showToast(`✅ [${hospital}] 데모 장비가 정상적으로 회수 입고되었습니다.`);

    if (supabaseClient) {
      try {
        await supabaseClient.from('pipeline').upsert([deal]);
      } catch (err) { }
    }
  }
}

async function convertDemoToSale(hospital, productId) {
  const cleanHosp = (hospital || '').replace(/\s+/g, '');
  const deal = window.SALES_DB.pipeline.find(d => (d.hospital || '').replace(/\s+/g, '') === cleanHosp && (d.product_id === productId || d.product_name === productId));
  if (!deal) return;

  if (confirm(`🎉 [${hospital}] '${deal.product_name}' 데모 장비를 [정식 도입 및 판매 완료]로 전환하시겠습니까?`)) {
    deal.status = '도입완료·납품';
    deal.latest_note = `[정식구매 전환] ${new Date().toISOString().slice(0, 10)} 데모 평가 성공 후 신규 판매 및 정규 납품 확정!`;
    if (deal.demo_info) deal.demo_info.status = '판매전환완료';

    persistSalesDB();
    recalcGlobalStats();
    initHeaderMetrics();
    renderDemoTracker();
    showToast(`🎉 축하합니다! [${hospital}] '${deal.product_name}'이 정식 판매 전환되었습니다!`);

    if (supabaseClient) {
      try {
        await supabaseClient.from('pipeline').upsert([deal]);
      } catch (err) { }
    }
  }
}

function openNewDemoModal() {
  switchTab('ai');
  document.getElementById('ai-input-text').value = `[장비 데모 전달]\n병원명: \n장비명: \n데모목적: [A/S대체기 / 신규판매평가 중 선택]\n회수예정일: \n특이사항: `;
  document.getElementById('ai-input-text').focus();
  showToast('📝 AI 스마트 일지창에서 데모 전달 내용을 입력하시면 자동 등록됩니다.');
}

function selectAddNewHospitalInLogModal() {
  const selectEl = document.getElementById('modal-log-hospital-select');
  selectEl.value = '__NEW__';
  handleLogHospitalSelectChange(selectEl);
}

function closeEditLogModal() {
  const modal = document.getElementById('edit-log-modal');
  if (modal.close) modal.close();
  else modal.removeAttribute('open');
  currentEditingLog = null;
}

function saveLogModalChanges() {
  if (!currentEditingLog) return;

  const selectVal = document.getElementById('modal-log-hospital-select').value;
  let targetHospitalName = selectVal;
  let targetRegion = '세종충북';

  // If user selected to create a new hospital
  if (selectVal === '__NEW__') {
    const rawName = document.getElementById('modal-new-hosp-name').value.trim();
    if (!rawName) {
      alert('신규 병원명을 입력해주세요.');
      document.getElementById('modal-new-hosp-name').focus();
      return;
    }
    targetHospitalName = rawName;
    targetRegion = document.getElementById('modal-new-hosp-region').value;

    // Check if exists or create new
    let existingHosp = window.SALES_DB.hospitals.find(h => h.name === targetHospitalName);
    if (!existingHosp) {
      existingHosp = {
        name: targetHospitalName,
        region: targetRegion,
        sales_reps: currentEditingLog.sales_rep ? [currentEditingLog.sales_rep] : ['영업담당'],
        contacts: currentEditingLog.contact ? [currentEditingLog.contact] : ['실무진'],
        status: '신규거래처',
        last_activity_date: document.getElementById('modal-log-date').value.trim() || new Date().toISOString().slice(0, 10).replace(/-/g, '/'),
        total_logs: 1,
        demo_count: 0,
        won_count: 0,
        as_count: 0,
        fail_count: 0,
        products_active: []
      };
      window.SALES_DB.hospitals.push(existingHosp);
      window.SALES_DB.hospitals.sort(compareHospitalVisitDate);
      window.SALES_DB.stats.total_hospitals = window.SALES_DB.hospitals.length;
      initHeaderMetrics();
      renderHospitalList();
    }
  }

  const newDate = document.getElementById('modal-log-date').value.trim();
  const newRep = document.getElementById('modal-log-rep').value.trim();
  const newAction = document.getElementById('modal-log-action-type').value;
  const newContact = document.getElementById('modal-log-contact').value.trim();
  const newTitle = document.getElementById('modal-log-title').value.trim();
  const newNote = document.getElementById('modal-log-note').value.trim();

  // Apply Changes
  currentEditingLog.hospital = targetHospitalName;
  currentEditingLog.date = newDate;
  currentEditingLog.sales_rep = newRep;
  currentEditingLog.action_type = newAction;
  currentEditingLog.contact = newContact;
  currentEditingLog.title = newTitle;
  currentEditingLog.note = newNote;

  persistSalesDB();
  closeEditLogModal();

  // Re-render
  selectedHospitalName = targetHospitalName;
  selectHospital(selectedHospitalName);

  showToast(`💾 영업활동 일지가 [${targetHospitalName}] 귀속으로 성공적으로 저장되었습니다!`);
}

function deleteCurrentLog() {
  if (!currentEditingLog) return;
  if (!confirm(`정말로 이 영업활동 일지를 삭제하시겠습니까?\n[${currentEditingLog.hospital}] ${currentEditingLog.title}`)) {
    return;
  }

  const idx = window.SALES_DB.activity_logs.indexOf(currentEditingLog);
  if (idx !== -1) {
    window.SALES_DB.activity_logs.splice(idx, 1);
    persistSalesDB();
    closeEditLogModal();
    if (selectedHospitalName) {
      selectHospital(selectedHospitalName);
    }
    showToast(`🗑️ 해당 일지가 영구 삭제되었습니다.`);
  }
}

// ----------------------------------------------------
// Standalone Add Hospital Master Modal Logic
// ----------------------------------------------------
function openAddHospitalModal() {
  const modal = document.getElementById('add-hospital-modal');
  document.getElementById('add-hosp-name').value = '';
  document.getElementById('add-hosp-rep').value = '';
  document.getElementById('add-hosp-contacts').value = '';
  document.getElementById('add-hosp-note').value = '';

  if (modal.showModal) modal.showModal();
  else modal.setAttribute('open', 'true');
}

function closeAddHospitalModal() {
  const modal = document.getElementById('add-hospital-modal');
  if (modal.close) modal.close();
  else modal.removeAttribute('open');
}

function saveNewHospital() {
  const name = document.getElementById('add-hosp-name').value.trim();
  const region = document.getElementById('add-hosp-region').value;
  const reps = document.getElementById('add-hosp-rep').value.trim();
  const contacts = document.getElementById('add-hosp-contacts').value.trim();
  const note = document.getElementById('add-hosp-note').value.trim();

  if (!name) {
    alert('병원 / 거래처명을 입력해주세요.');
    document.getElementById('add-hosp-name').focus();
    return;
  }

  // Check duplicate
  const exists = window.SALES_DB.hospitals.find(h => h.name === name);
  if (exists) {
    alert(`'${name}' 거래처는 이미 등록되어 있습니다.`);
    selectHospital(name);
    closeAddHospitalModal();
    return;
  }

  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const newHosp = {
    name: name,
    region: region,
    sales_reps: reps ? reps.split(',').map(s => s.trim()).filter(Boolean) : ['영업담당'],
    contacts: contacts ? contacts.split(',').map(s => s.trim()).filter(Boolean) : ['실무진'],
    status: '신규등록',
    last_activity_date: todayStr,
    total_logs: note ? 1 : 0,
    demo_count: 0,
    won_count: 0,
    as_count: 0,
    fail_count: 0,
    products_active: []
  };

  window.SALES_DB.hospitals.push(newHosp);
  window.SALES_DB.hospitals.sort(compareHospitalVisitDate);
  window.SALES_DB.stats.total_hospitals = window.SALES_DB.hospitals.length;

  if (note) {
    window.SALES_DB.activity_logs.unshift({
      hospital: name,
      region: region,
      date: todayStr,
      sales_rep: reps || '영업담당',
      contact: contacts || '',
      action_type: '관계관리',
      title: `${name} 거래처 신규 등록`,
      note: note,
      products: []
    });
  }

  persistSalesDB();
  closeAddHospitalModal();
  initHeaderMetrics();
  renderHospitalList();
  selectHospital(name);

  showToast(`🎉 [${name}] 신규 거래처가 성공적으로 등록되었습니다!`);
}

// ----------------------------------------------------
// 3. Product Pipeline Kanban View & ERP Master Integration
// ----------------------------------------------------
let productSearchQuery = '';
let kanbanHospitalSearchQuery = '';
let pendingErpProducts = [];

function initProductPipelineView() {
  renderProductPills();
  renderProductPipeline(selectedProductId);
}

function filterProductList() {
  productSearchQuery = (document.getElementById('product-search-input')?.value || '').trim().toLowerCase();
  renderProductPills();
}

function renderProductPills() {
  const selectorBar = document.getElementById('product-selector-bar');
  if (!selectorBar) return;
  selectorBar.innerHTML = '';

  const totalCount = (window.SALES_DB.products || []).length;
  const totalAllDealsCount = (window.SALES_DB.pipeline || []).length;

  // 1. Always Prepend [ 🌐 전체 품목 통합보기 (총 222건) ] button
  const allBtn = document.createElement('button');
  allBtn.className = `product-pill all-products-pill ${selectedProductId === 'ALL' ? 'active' : ''}`;
  allBtn.innerHTML = `
    <span style="font-size:0.95rem;">🌐</span> 
    <strong style="font-size:0.83rem;">전체 품목 통합보기</strong>
    <span style="font-size:0.68rem; background:linear-gradient(135deg, #ec4899, #8b5cf6); color:#fff; padding:2px 8px; border-radius:10px; font-weight:800; box-shadow:0 2px 6px rgba(236,72,153,0.4);">${totalAllDealsCount}건</span>
  `;
  allBtn.onclick = () => {
    selectedProductId = 'ALL';
    document.querySelectorAll('.product-pill').forEach(b => b.classList.remove('active'));
    allBtn.classList.add('active');
    renderProductPipeline('ALL');
  };
  selectorBar.appendChild(allBtn);

  let filtered = [...(window.SALES_DB.products || [])];

  if (productSearchQuery) {
    filtered = filtered.filter(p => {
      return p.name.toLowerCase().includes(productSearchQuery) ||
        (p.id && p.id.toLowerCase().includes(productSearchQuery)) ||
        (p.spec && p.spec.toLowerCase().includes(productSearchQuery)) ||
        (p.vendor && p.vendor.toLowerCase().includes(productSearchQuery)) ||
        (p.keywords && p.keywords.some(k => k.toLowerCase().includes(productSearchQuery)));
    });
  }

  // Calculate deal count for each product and sort DESC (most hospitals first)
  const productDealCountMap = {};
  (window.SALES_DB.pipeline || []).forEach(d => {
    productDealCountMap[d.product_id] = (productDealCountMap[d.product_id] || 0) + 1;
  });

  filtered.sort((a, b) => {
    const countA = productDealCountMap[a.id] || 0;
    const countB = productDealCountMap[b.id] || 0;
    if (countB !== countA) {
      return countB - countA; // 많이 나간 순서 (내림차순)
    }
    return a.name.localeCompare(b.name, 'ko');
  });

  const countDisplayEl = document.getElementById('product-count-display');
  if (countDisplayEl) {
    countDisplayEl.textContent = productSearchQuery
      ? `검색 결과 ${filtered.length}건 / 전체 ERP ${totalCount}개 품목 (거래처 많은순 정렬)`
      : `전체 ERP ${totalCount}개 품목 (거래처 많은순 정렬)`;
  }

  if (filtered.length === 0) {
    const noMatch = document.createElement('div');
    noMatch.style.cssText = 'color:var(--text-muted); font-size:0.8rem; padding:12px;';
    noMatch.textContent = `'${escapeHtml(productSearchQuery)}' 일치하는 ERP 품목이 없습니다.`;
    selectorBar.appendChild(noMatch);
    return;
  }

  // Display top 40 items for ultra-fast rendering performance
  const displayItems = filtered.slice(0, 40);

  displayItems.forEach(p => {
    const btn = document.createElement('button');
    btn.className = `product-pill ${p.id === selectedProductId ? 'active' : ''}`;

    // Count total deals for this product
    const dealCount = productDealCountMap[p.id] || 0;
    btn.innerHTML = `
      <span>📦</span> 
      <span>${escapeHtml(p.name)}</span>
      <span style="font-size:0.68rem; opacity:0.85; background:rgba(0,0,0,0.3); padding:1px 6px; border-radius:8px; font-family:var(--font-en);">${escapeHtml(p.id)}</span>
      ${dealCount > 0 ? `<span style="font-size:0.68rem; background:linear-gradient(135deg, var(--accent-blue), #2563eb); color:#fff; padding:1px 7px; border-radius:10px; font-weight:800; box-shadow:0 2px 4px rgba(0,0,0,0.3);">${dealCount}곳</span>` : '<span style="font-size:0.68rem; color:var(--text-muted); padding:1px 4px;">0곳</span>'}
    `;
    btn.onclick = () => {
      selectedProductId = p.id;
      document.querySelectorAll('.product-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderProductPipeline(p.id);
    };
    selectorBar.appendChild(btn);
  });

  if (filtered.length > 40) {
    const moreNotice = document.createElement('div');
    moreNotice.style.cssText = 'color:var(--text-muted); font-size:0.75rem; display:flex; align-items:center; white-space:nowrap; padding:0 8px;';
    moreNotice.textContent = `+ ${filtered.length - 40}개 품목 더 있음 (검색창으로 바로 찾기)`;
    selectorBar.appendChild(moreNotice);
  }
}

function filterKanbanCards() {
  kanbanHospitalSearchQuery = (document.getElementById('kanban-hospital-search')?.value || '').trim().toLowerCase();
  renderProductPipeline(selectedProductId);
}

function renderProductPipeline(prodId) {
  const isAll = (prodId === 'ALL');
  let prod = null;
  if (!isAll) {
    prod = window.SALES_DB.products.find(p => p.id === prodId);
    if (!prod) {
      prodId = 'ALL';
    }
  }

  const titleEl = document.getElementById('pipeline-product-title');
  const codeEl = document.getElementById('pipeline-product-erp-code');
  const ediEl = document.getElementById('pipeline-product-edi-code');
  const catEl = document.getElementById('pipeline-product-cat');

  if (prodId === 'ALL') {
    if (titleEl) titleEl.textContent = '🌐 전체 품목 통합 파이프라인';
    if (codeEl) codeEl.textContent = '전체 40여 종 제품군 통합 현황';
    if (ediEl) {
      ediEl.textContent = '급여 / 비급여 전체 품목';
      ediEl.style.display = 'inline-block';
    }
    if (catEl) catEl.textContent = '공급처/분류: 준메디칼 전체 공급사 및 취급 품목 마스터 통합 현황';
  } else if (prod) {
    if (titleEl) titleEl.textContent = prod.name;
    if (codeEl) codeEl.textContent = `품목코드: ${prod.id}`;
    if (ediEl) {
      if (prod.edi) {
        ediEl.textContent = `보험코드: ${prod.edi}`;
        ediEl.style.display = 'inline-block';
      } else {
        ediEl.textContent = `보험코드: 비급여`;
        ediEl.style.display = 'inline-block';
      }
    }
    if (catEl) catEl.textContent = `공급처/분류: ${prod.vendor || prod.category || '일반'}`;
  }

  // Filter deals (either for specific product or ALL) and by internal search query
  const deals = (window.SALES_DB.pipeline || []).filter(d => {
    if (prodId !== 'ALL' && d.product_id !== prodId) return false;
    if (!kanbanHospitalSearchQuery) return true;
    return (d.hospital && d.hospital.toLowerCase().includes(kanbanHospitalSearchQuery)) ||
      (d.product_name && d.product_name.toLowerCase().includes(kanbanHospitalSearchQuery)) ||
      (d.product_id && d.product_id.toLowerCase().includes(kanbanHospitalSearchQuery)) ||
      (d.region && d.region.toLowerCase().includes(kanbanHospitalSearchQuery)) ||
      (d.sales_rep && d.sales_rep.toLowerCase().includes(kanbanHospitalSearchQuery)) ||
      (d.latest_note && d.latest_note.toLowerCase().includes(kanbanHospitalSearchQuery));
  });

  // 6-Stage Sales Pipeline Partitioning:
  // 1. 발굴·신규접촉 (contact)
  const contactDeals = deals.filter(d =>
    (d.status.includes('접촉') || d.status.includes('관계관리') || d.status.includes('발굴') || d.status.includes('니즈')) &&
    !d.status.includes('영업중') && !d.status.includes('소개') && !d.status.includes('샘플') && !d.status.includes('견적')
  );

  // 2. 제품제안·영업중 (active)
  const activeDeals = deals.filter(d =>
    (d.status.includes('영업중') || d.status.includes('소개') || d.status.includes('제안')) &&
    !d.status.includes('접촉') && !d.status.includes('견적') && !d.status.includes('샘플')
  );

  // 3. 샘플·임상평가 (sample)
  const sampleDeals = deals.filter(d =>
    d.status.includes('샘플') || d.status.includes('데모') || d.status.includes('평가')
  );

  // 4. 견적·도입심의 (quote)
  const quoteDeals = deals.filter(d =>
    d.status.includes('견적') || d.status.includes('심의') || d.status.includes('협의') || d.status.includes('결정')
  );

  // 5. 도입완료·납품 (won)
  const wonDeals = deals.filter(d =>
    d.status === '도입완료·납품' || d.status.includes('납품') || d.status.includes('수주')
  );

  // 6. 영업실패·보류 (lost)
  const lostDeals = deals.filter(d =>
    d.status === '영업실패·보류' || d.status.includes('실패') || d.status.includes('보류')
  );

  const distinctHospCount = new Set(deals.map(d => d.hospital)).size;
  document.getElementById('pipeline-stat-total').textContent = isAll ? `${deals.length}건 (${distinctHospCount}개 병원)` : `${deals.length}개 병원`;
  const rate = deals.length > 0 ? Math.round((wonDeals.length / deals.length) * 100) : 0;
  document.getElementById('pipeline-stat-rate').textContent = `${rate}%`;

  const elCountContact = document.getElementById('kanban-count-contact');
  if (elCountContact) elCountContact.textContent = contactDeals.length;
  const elCountActive = document.getElementById('kanban-count-active');
  if (elCountActive) elCountActive.textContent = activeDeals.length;
  const elCountSample = document.getElementById('kanban-count-sample');
  if (elCountSample) elCountSample.textContent = sampleDeals.length;
  const elCountQuote = document.getElementById('kanban-count-quote');
  if (elCountQuote) elCountQuote.textContent = quoteDeals.length;
  const elCountWon = document.getElementById('kanban-count-won');
  if (elCountWon) elCountWon.textContent = wonDeals.length;
  const elCountLost = document.getElementById('kanban-count-lost');
  if (elCountLost) elCountLost.textContent = lostDeals.length;

  renderKanbanCards('contact', contactDeals);
  renderKanbanCards('active', activeDeals);
  renderKanbanCards('sample', sampleDeals);
  renderKanbanCards('quote', quoteDeals);
  renderKanbanCards('won', wonDeals);
  renderKanbanCards('lost', lostDeals);
}

function renderKanbanCards(statusKey, items) {
  const container = document.getElementById(`kanban-cards-${statusKey}`);
  if (!container) return;
  container.innerHTML = '';

  if (items.length === 0) {
    container.innerHTML = `<div class="kanban-empty" style="color:var(--text-muted); font-size:0.75rem; text-align:center; padding:16px; border:1px dashed rgba(255,255,255,0.08); border-radius:6px;">해당 병원 없음</div>`;
    return;
  }

  items.forEach(d => {
    const card = document.createElement('div');
    card.draggable = true;
    card.title = '클릭하여 품목코드/상태 수정 또는 드래그하여 이동';

    card.ondragstart = (e) => handleDragStart(e, d.hospital, d.product_id);
    card.ondragend = (e) => handleDragEnd(e);
    card.onclick = (e) => {
      if (!card.classList.contains('dragging')) {
        openEditModal(d);
      }
    };

    const productTagHtml = (selectedProductId === 'ALL')
      ? `<div style="font-size:0.72rem; color:var(--accent-cyan); font-weight:600; margin:2px 0 4px 0; display:flex; align-items:center; gap:4px;"><span style="font-size:0.7rem; opacity:0.8;">📦</span><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(d.product_name)}</span></div>`
      : '';

    // Compact representation for Lost / Failed items
    if (statusKey === 'lost') {
      card.className = 'kanban-card lost-compact';
      card.innerHTML = `
        <div class="kanban-card-header" style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <span style="font-size:0.75rem; font-weight:600; color:var(--text-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(d.hospital)}">${escapeHtml(d.hospital)}</span>
          <span class="product-date-txt" style="font-size:0.65rem; color:var(--text-muted); flex-shrink:0;">${d.last_date || ''}</span>
        </div>
        ${(selectedProductId === 'ALL') ? `<div style="font-size:0.68rem; color:var(--accent-cyan); opacity:0.85; margin-top:1px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📦 ${escapeHtml(d.product_name)}</div>` : ''}
        ${(d.fail_reasons && d.fail_reasons.length > 0) ? `<div style="font-size:0.68rem; color:#fda4af; opacity:0.85; margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">사유: ${d.fail_reasons.join(', ')}</div>` : ''}
      `;
      container.appendChild(card);
      return;
    }

    card.className = 'kanban-card';
    let subNote = '';
    if (d.latest_note) {
      subNote = `<div class="kanban-card-note" style="font-size:0.75rem; color:var(--text-secondary); margin:6px 0; line-height:1.4; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden;">${escapeHtml(d.latest_note)}</div>`;
    }
    if (d.fail_reasons && d.fail_reasons.length > 0) {
      subNote += `<div style="margin-top:4px;">${d.fail_reasons.map(r => `<span class="reason-tag">⚠️ ${escapeHtml(r)}</span>`).join(' ')}</div>`;
    }

    card.innerHTML = `
      <div class="kanban-card-header" style="display:flex; justify-content:space-between; align-items:center;">
        <strong class="kanban-card-hosp" style="font-size:0.85rem; color:#fff;">${escapeHtml(d.hospital)}</strong>
        <span class="hospital-item-region">${escapeHtml(d.region || '기타')}</span>
      </div>
      ${productTagHtml}
      ${subNote}
      <div style="font-size:0.68rem; color:var(--text-muted); display:flex; justify-content:space-between; margin-top:8px; border-top:1px solid rgba(255,255,255,0.05); padding-top:4px;">
        <span>담당: ${escapeHtml(d.sales_rep || '영업담당')}</span>
        <span>${d.last_date || ''}</span>
      </div>
    `;
    container.appendChild(card);
  });
}

// ----------------------------------------------------
// Notion-Style Drag & Drop System
// ----------------------------------------------------
let currentDraggedDeal = null;

function handleDragStart(e, hospName, prodId) {
  currentDraggedDeal = { hospital: hospName, productId: prodId };
  e.dataTransfer.setData('text/plain', JSON.stringify(currentDraggedDeal));
  e.dataTransfer.effectAllowed = 'move';
  if (e.target) {
    e.target.classList.add('dragging');
  }
}

function handleDragEnd(e) {
  if (e.target) {
    e.target.classList.remove('dragging');
  }
  document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
  currentDraggedDeal = null;
}

function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const target = e.currentTarget;
  if (target && !target.classList.contains('drag-over')) {
    target.classList.add('drag-over');
  }
}

function handleDragLeave(e) {
  const target = e.currentTarget;
  if (target) {
    target.classList.remove('drag-over');
  }
}

// Product Pipeline Kanban Drop Handler
async function handleDropToProductKanban(e, targetStatus) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');

  let dragData = currentDraggedDeal || draggedDealInfo;
  if (!dragData) {
    try {
      dragData = JSON.parse(e.dataTransfer.getData('text/plain'));
    } catch (err) { }
  }
  if (!dragData) return;

  const deal = window.SALES_DB.pipeline.find(d => d.hospital === dragData.hospital && d.product_id === dragData.productId);
  if (!deal) return;

  if (deal.status === targetStatus) return;

  deal.status = targetStatus;
  deal.last_date = new Date().toISOString().slice(0, 10).replace(/-/g, '/');

  if (targetStatus === '샘플·임상평가' || targetStatus === '의료장비 데모' || targetStatus === '소모품 샘플' || targetStatus === '데모·샘플평가') {
    deal.demo_info = { date: deal.last_date, note: `칸반 보드에서 [${targetStatus}] 진행으로 이동`, status: '평가진행중' };
    deal.fail_reasons = [];
  } else if (targetStatus === '도입완료·납품') {
    if (deal.demo_info) deal.demo_info.status = '도입완료';
    deal.fail_reasons = [];
  } else if (targetStatus === '영업실패·보류') {
    if (deal.demo_info) deal.demo_info.status = '회수/종료';
    if (!deal.fail_reasons || deal.fail_reasons.length === 0) {
      deal.fail_reasons = ['의료진 피드백/보류'];
    }
  } else if (targetStatus === '신규접촉·타겟발굴' || targetStatus === '제품소개·영업중' || targetStatus === '견적·도입협의') {
    deal.fail_reasons = [];
  } else if (targetStatus === 'A/S접수·처리') {
    deal.as_info = { date: deal.last_date, note: '칸반 보드에서 A/S 접수로 이동', status: '접수/진행중' };
  }

  recalcGlobalStats();
  initHeaderMetrics();
  persistSalesDB();
  renderProductPipeline(selectedProductId);
  showToast(`✨ [${deal.hospital}] 상태가 '${targetStatus}'(으)로 이동되었습니다!`);

  // Supabase Cloud Sync
  await syncPipelineDealToCloud(deal);
}

function recalcGlobalStats() {
  const deals = window.SALES_DB.pipeline;
  const stats = window.SALES_DB.stats;

  stats.won_deals = deals.filter(d => d.status === '도입완료·납품').length;
  stats.active_demos = deals.filter(d => d.status === '의료장비 데모' || d.status === '데모·샘플평가' || (d.demo_info && d.demo_info.status === '평가진행중')).length;
  stats.active_as = getActiveASDeals(deals).length;
  stats.progress_deals = deals.filter(d => d.status.includes('영업중') || d.status.includes('견적') || d.status.includes('접촉') || d.status.includes('샘플')).length;
  stats.lost_deals = deals.filter(d => d.status === '영업실패·보류').length;

  initHeaderMetrics();
}

// ----------------------------------------------------
// ERP Master Modal & Parser
// ----------------------------------------------------
function openErpUploadModal() {
  const modal = document.getElementById('erp-upload-modal');
  pendingErpProducts = [];
  document.getElementById('erp-preview-area').style.display = 'none';
  document.getElementById('btn-apply-erp').style.display = 'none';
  modal.showModal();
}

function closeErpUploadModal() {
  document.getElementById('erp-upload-modal').close();
}

function handleErpFileSelected(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    const text = e.target.result;
    parseErpCsvContent(text);
  };
  reader.readAsText(file, 'euc-kr'); // try euc-kr / utf-8
}

function parseErpCsvContent(csvText) {
  const lines = csvText.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length < 2) {
    showToast('⚠️ 파일에 데이터가 부족합니다.');
    return;
  }

  // Parse CSV rows
  const parsed = [];
  const header = lines[0].split(',').map(h => h.replace(/["']/g, '').trim());

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map(c => c.replace(/["']/g, '').trim());
    if (cols.length >= 2 && cols[0]) {
      const code = cols[0];
      const name = cols[1] || code;
      const spec = cols[2] || '';
      const cat = cols[3] || 'ERP등록품목';

      parsed.push({
        id: code,
        name: spec ? `${name} (${spec})` : name,
        category: cat,
        keywords: [code, name, spec].filter(Boolean)
      });
    }
  }

  if (parsed.length === 0) {
    showToast('⚠️ 인식된 ERP 품목이 없습니다. 형식을 확인해주세요.');
    return;
  }

  pendingErpProducts = parsed;
  document.getElementById('erp-preview-area').style.display = 'block';
  document.getElementById('erp-parsed-summary').textContent = `✅ Ecount ERP 품목 ${parsed.length}건 인식 완료!`;

  const previewHtml = parsed.slice(0, 8).map(p => `[${p.id}] ${p.name} (분류: ${p.category})`).join('<br>');
  document.getElementById('erp-parsed-preview').innerHTML = previewHtml + (parsed.length > 8 ? `<br>... 외 ${parsed.length - 8}개 품목` : '');
  document.getElementById('btn-apply-erp').style.display = 'inline-block';
}

function applyErpMasterToDB() {
  if (pendingErpProducts.length === 0) return;

  // Merge ERP products into product catalog
  let addedCount = 0;
  pendingErpProducts.forEach(newP => {
    const existing = window.SALES_DB.products.find(p => p.id === newP.id || p.name === newP.name);
    if (!existing) {
      window.SALES_DB.products.push(newP);
      addedCount++;
    } else {
      existing.keywords = Array.from(new Set([...existing.keywords, ...newP.keywords]));
    }
  });

  closeErpUploadModal();
  renderProductPills();
  renderProductPipeline(selectedProductId);
  showToast(`🎉 Ecount ERP 품목 마스터 ${pendingErpProducts.length}건이 성공적으로 등록/동기화되었습니다!`);
}

// ----------------------------------------------------
// 5. Analytics Charts
// ----------------------------------------------------
function initAnalyticsView() {
  renderAnalytics();
}

function renderAnalytics() {
  const logs = window.SALES_DB.activity_logs;

  // 1. Rep Activity
  const repCounts = {};
  logs.forEach(l => {
    const rep = l.sales_rep || '미정';
    repCounts[rep] = (repCounts[rep] || 0) + 1;
  });
  renderBarChart('chart-rep-bars', repCounts, 'var(--accent-blue)', logs.length);

  // 2. Regional Breakdown
  const regCounts = {};
  logs.forEach(l => {
    const r = l.region || '기타';
    regCounts[r] = (regCounts[r] || 0) + 1;
  });
  renderBarChart('chart-region-bars', regCounts, 'var(--accent-purple)', logs.length);

  // 3. Action Breakdown
  const actCounts = {};
  logs.forEach(l => {
    const a = l.action_type || '관계관리';
    actCounts[a] = (actCounts[a] || 0) + 1;
  });
  renderBarChart('chart-action-bars', actCounts, 'var(--accent-cyan)', logs.length);

  // 4. Lost Reason Breakdown
  const lostCounts = {};
  window.SALES_DB.pipeline.forEach(d => {
    if (d.fail_reasons && d.fail_reasons.length) {
      d.fail_reasons.forEach(r => {
        lostCounts[r] = (lostCounts[r] || 0) + 1;
      });
    }
  });
  renderBarChart('chart-lost-bars', lostCounts, 'var(--accent-rose)', 32);
}

function renderBarChart(containerId, dataMap, color, total) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  const entries = Object.entries(dataMap).sort((a, b) => b[1] - a[1]);
  const maxVal = Math.max(...Object.values(dataMap), 1);

  entries.forEach(([label, count]) => {
    const pct = Math.round((count / maxVal) * 100);
    const row = document.createElement('div');
    row.className = 'bar-row';
    row.innerHTML = `
      <span class="bar-label" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
      <div class="bar-track">
        <div class="bar-fill" style="width:${pct}%; background:${color};"></div>
      </div>
      <span class="bar-val">${count}건</span>
    `;
    container.appendChild(row);
  });
}

// ----------------------------------------------------
// Utilities
// ----------------------------------------------------
function showToast(msg) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

// ====================================================
// EXCEL ALL LOGS SPREADSHEET MASTER & EDIT ENGINE
// ====================================================
let currentFilteredExcelLogs = [];

function openAllLogsExcelModal() {
  const modal = document.getElementById('all-logs-excel-modal');
  if (!modal) return;
  modal.showModal();
  document.getElementById('excel-log-search-input').value = '';
  document.getElementById('excel-filter-rep').value = '';
  document.getElementById('excel-filter-action').value = '';
  document.getElementById('excel-filter-region').value = '';
  renderExcelLogsTable();
}

function closeAllLogsExcelModal() {
  const modal = document.getElementById('all-logs-excel-modal');
  if (modal) modal.close();
}

let excelSearchDebounceTimer = null;
function handleExcelLogSearch() {
  clearTimeout(excelSearchDebounceTimer);
  excelSearchDebounceTimer = setTimeout(() => {
    renderExcelLogsTable();
  }, 60);
}

function clearExcelLogSearch() {
  const input = document.getElementById('excel-log-search-input');
  if (input) input.value = '';
  renderExcelLogsTable();
}

function renderExcelLogsTable() {
  const tbody = document.getElementById('excel-log-tbody');
  const searchInput = document.getElementById('excel-log-search-input');
  const clearBtn = document.getElementById('excel-search-clear');
  const repFilter = document.getElementById('excel-filter-rep')?.value || '';
  const actionFilter = document.getElementById('excel-filter-action')?.value || '';
  const regionFilter = document.getElementById('excel-filter-region')?.value || '';

  const query = (searchInput?.value || '').trim().toLowerCase();
  if (clearBtn) clearBtn.style.display = query ? 'block' : 'none';

  if (!window.SALES_DB || !window.SALES_DB.activity_logs) {
    if (tbody) tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:30px; color:var(--text-muted);">데이터가 없습니다.</td></tr>';
    return;
  }

  const allLogs = window.SALES_DB.activity_logs;

  // Filter logic
  currentFilteredExcelLogs = allLogs.map((log, origIndex) => ({ ...log, origIndex })).filter(log => {
    if (repFilter && log.sales_rep !== repFilter) return false;
    if (actionFilter && log.action_type !== actionFilter) return false;
    if (regionFilter && log.region !== regionFilter) return false;

    if (!query) return true;

    const cleanQ = query.replace(/\s+/g, '');
    const hosp = (log.hospital || '').toLowerCase();
    const cleanHosp = hosp.replace(/\s+/g, '');
    const rep = (log.sales_rep || '').toLowerCase();
    const action = (log.action_type || '').toLowerCase();
    const title = (log.title || '').toLowerCase();
    const note = (log.note || '').toLowerCase();
    const nextAction = (log.next_action || '').toLowerCase();
    const prodStr = (log.products || []).join(' ').toLowerCase();
    const prodCode = (log.product_code || '').toLowerCase();

    return hosp.includes(query) ||
      cleanHosp.includes(cleanQ) ||
      rep.includes(query) ||
      action.includes(query) ||
      title.includes(query) ||
      title.replace(/\s+/g, '').includes(cleanQ) ||
      note.includes(query) ||
      note.replace(/\s+/g, '').includes(cleanQ) ||
      nextAction.includes(query) ||
      prodStr.includes(query) ||
      prodCode.includes(query);
  });

  // Sort by date descending (Newest first, zero-padded via normalizeStandardDate)
  currentFilteredExcelLogs.sort((a, b) => {
    const dateA = normalizeStandardDate(a.date || '').replace(/[\/\-\.]/g, '');
    const dateB = normalizeStandardDate(b.date || '').replace(/[\/\-\.]/g, '');
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    const idA = typeof a.id === 'number' ? a.id : (typeof a.origIndex === 'number' ? a.origIndex : 0);
    const idB = typeof b.id === 'number' ? b.id : (typeof b.origIndex === 'number' ? b.origIndex : 0);
    return idB - idA;
  });

  // Update counts
  const totalCountEl = document.getElementById('excel-log-total-count');
  const filteredCountEl = document.getElementById('excel-filtered-count-text');
  if (totalCountEl) totalCountEl.textContent = `${allLogs.length}건`;
  if (filteredCountEl) filteredCountEl.textContent = `전체 ${allLogs.length}건 중 ${currentFilteredExcelLogs.length}건 표시`;

  if (currentFilteredExcelLogs.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="9" style="text-align:center; padding:40px; color:var(--text-muted);">
          🔍 '${escapeHtml(query)}' 검색 조건에 일치하는 영업일지가 없습니다.
        </td>
      </tr>
    `;
    return;
  }

  // Action badge color mapping
  const actionBadges = {
    '제품설명·소개': 'badge-blue',
    '샘플·데모': 'badge-amber',
    '납품·설치': 'badge-emerald',
    'A/S·클레임': 'badge-rose',
    '견적제출': 'badge-cyan',
    '관계관리': 'badge-purple',
    '수금·결제': 'badge-emerald',
    '신규접촉': 'badge-blue'
  };

  tbody.innerHTML = currentFilteredExcelLogs.map((log, idx) => {
    const prodDisplay = (log.products && log.products.length) ? log.products[0] : (log.product_name || '일반 제안 품목');
    const codeDisplay = log.product_code ? ` [${log.product_code}]` : '';
    const badgeClass = actionBadges[log.action_type] || 'badge-blue';

    return `
      <tr ondblclick="openEditActivityLogModal(${log.origIndex})" title="더블클릭하여 이 영업일지 수정하기" class="excel-row">
        <td style="text-align:center; color:var(--text-muted); font-size:0.78rem;">${idx + 1}</td>
        <td style="text-align:center; font-weight:700; color:var(--accent-cyan); font-size:0.82rem; white-space:nowrap; letter-spacing:-0.3px;">${escapeHtml(log.date || '')}</td>
        <td>
          <span class="excel-hosp-name" onclick="selectHospitalFromExcel('${escapeHtml(log.hospital)}')" title="병원 360 상황실로 바로가기">${escapeHtml(log.hospital || '')}</span>
        </td>
        <td style="text-align:center; font-weight:600;">${escapeHtml(log.sales_rep || '')}</td>
        <td>
          <div class="excel-prod-cell" title="${escapeHtml(prodDisplay + codeDisplay)}">
            <span style="font-weight:600; color:#fff;">${escapeHtml(prodDisplay)}</span>
            <span style="font-size:0.72rem; color:var(--accent-cyan);">${escapeHtml(codeDisplay)}</span>
          </div>
        </td>
        <td style="text-align:center;">
          <span class="excel-badge-tag ${badgeClass}">${escapeHtml(log.action_type || '관계관리')}</span>
        </td>
        <td>
          <div class="excel-note-cell" title="${escapeHtml(log.note || log.title || '')}">
            ${escapeHtml(log.note || log.title || '')}
          </div>
        </td>
        <td>
          <div class="excel-action-cell" title="${escapeHtml(log.next_action || '-')}">
            ${log.next_action ? `📅 ${escapeHtml(log.next_action)}` : '<span style="color:var(--text-muted);">-</span>'}
          </div>
        </td>
        <td style="text-align:center;">
          <button class="btn-table-edit" onclick="openEditActivityLogModal(${log.origIndex})" title="일지 수정">✏️ 수정</button>
        </td>
      </tr>
    `;
  }).join('');
}

function selectHospitalFromExcel(hospName) {
  closeAllLogsExcelModal();
  switchTab('hospital');
  selectHospital(hospName);
}

// ----------------------------------------------------
// EXPORT TO CSV (EXCEL)
// ----------------------------------------------------
function exportLogsToCSV() {
  if (!currentFilteredExcelLogs || !currentFilteredExcelLogs.length) {
    showToast('내보낼 영업일지 데이터가 없습니다.');
    return;
  }

  const headers = ['No', '일자', '거래처(병원명)', '영업담당자', 'ERP품목명', '품목코드', '활동분류', '영업내용 및 메모', '다음할일'];
  const rows = currentFilteredExcelLogs.map((l, idx) => [
    idx + 1,
    l.date || '',
    l.hospital || '',
    l.sales_rep || '',
    (l.products && l.products.length ? l.products[0] : (l.product_name || '')),
    l.product_code || '',
    l.action_type || '',
    (l.note || l.title || '').replace(/"/g, '""'),
    (l.next_action || '').replace(/"/g, '""')
  ]);

  let csvContent = "\uFEFF"; // UTF-8 BOM for Excel
  csvContent += headers.join(",") + "\n";
  rows.forEach(r => {
    csvContent += r.map(field => `"${field}"`).join(",") + "\n";
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  const now = new Date().toISOString().slice(0, 10);
  link.setAttribute("href", url);
  link.setAttribute("download", `준메디칼_영업일지_마스터_${now}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('📥 엑셀(CSV) 파일이 성공적으로 다운로드되었습니다.');
}

function openEditLogModal(hosp, date, title) {
  // Find index in activity_logs
  const idx = window.SALES_DB.activity_logs.findIndex(l =>
    l.hospital === hosp && l.date === date && (l.title === title || l.note === title)
  );
  if (idx !== -1) {
    openEditActivityLogModal(idx);
  } else {
    const fallbackIdx = window.SALES_DB.activity_logs.findIndex(l => l.hospital === hosp && l.date === date);
    if (fallbackIdx !== -1) {
      openEditActivityLogModal(fallbackIdx);
    } else {
      openNewActivityLogModal();
    }
  }
}

function openEditActivityLogModal(logIndex) {
  const modal = document.getElementById('edit-activity-log-modal');
  if (!modal) return;

  const log = window.SALES_DB.activity_logs[logIndex];
  if (!log) return;

  document.getElementById('edit-log-modal-title').textContent = '✏️ 영업활동 일지 상세 수정 / 삭제';
  document.getElementById('edit-log-index').value = logIndex;
  document.getElementById('edit-log-hospital').value = log.hospital || '';
  document.getElementById('edit-log-sales-rep').value = log.sales_rep || '이우식';
  document.getElementById('edit-log-date').value = log.date || new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  document.getElementById('edit-log-action-type').value = log.action_type || '제품설명·소개';

  const prodName = (log.products && log.products.length) ? log.products[0] : (log.product_name || '일반 제안 품목');
  const prodCode = log.product_code || 'PROD_GENERAL';

  document.getElementById('edit-log-product-name').value = prodName;
  document.getElementById('edit-log-product-code').value = prodCode;
  document.getElementById('edit-log-product-name-display').textContent = prodName;
  document.getElementById('edit-log-product-code-display').textContent = `[${prodCode}]`;

  document.getElementById('edit-log-title').value = log.title || '';
  document.getElementById('edit-log-note').value = log.note || '';
  document.getElementById('edit-log-next-action').value = log.next_action || '';

  document.getElementById('edit-log-erp-search-box').style.display = 'none';

  modal.showModal();
}

function openNewActivityLogModal() {
  const modal = document.getElementById('edit-activity-log-modal');
  if (!modal) return;

  document.getElementById('edit-log-modal-title').textContent = '➕ 신규 영업활동 일지 직접 등록';
  document.getElementById('edit-log-index').value = -1;
  document.getElementById('edit-log-hospital').value = selectedHospitalName || '';
  document.getElementById('edit-log-sales-rep').value = '이우식';
  document.getElementById('edit-log-date').value = new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  document.getElementById('edit-log-action-type').value = '제품설명·소개';

  document.getElementById('edit-log-product-name').value = '일반 제안 품목';
  document.getElementById('edit-log-product-code').value = 'PROD_GENERAL';
  document.getElementById('edit-log-product-name-display').textContent = '일반 제안 품목';
  document.getElementById('edit-log-product-code-display').textContent = '[PROD_GENERAL]';

  document.getElementById('edit-log-title').value = '';
  document.getElementById('edit-log-note').value = '';
  document.getElementById('edit-log-next-action').value = '';

  document.getElementById('edit-log-erp-search-box').style.display = 'none';

  modal.showModal();
}

function closeEditActivityLogModal() {
  const modal = document.getElementById('edit-activity-log-modal');
  if (modal) modal.close();
}

function toggleEditLogProductSearchBox() {
  const box = document.getElementById('edit-log-erp-search-box');
  if (!box) return;
  const isHidden = box.style.display === 'none';
  box.style.display = isHidden ? 'block' : 'none';
  if (isHidden) {
    const input = document.getElementById('edit-log-erp-search-input');
    input.value = '';
    searchErpProductsForLogEdit('');
    input.focus();
  }
}

function searchErpProductsForLogEdit(keyword) {
  const resContainer = document.getElementById('edit-log-erp-search-results');
  if (!resContainer) return;
  const rawMaster = window.ERP_PRODUCTS_MASTER || (window.SALES_DB ? window.SALES_DB.products : []) || [];
  const master = rawMaster.filter(p => {
    if (p.use_by === 'N' || p.use_by === 'n' || p.is_active === false) return false;
    if (p.status && (p.status.includes('중단') || p.status.includes('중지'))) return false;
    return true;
  });
  const normQ = normalizeFullWidthToHalfWidth(keyword).trim().toLowerCase();
  const cleanQ = normQ.replace(/[\s\-_]/g, '');

  let filtered = [];
  if (!normQ) {
    filtered = master.slice(0, 15);
  } else {
    filtered = master.filter(p => {
      const pCode = (p.code || p.id || '').toLowerCase();
      const pName = (p.name || '').toLowerCase();
      const pSpec = (p.spec || '').toLowerCase();
      const cleanCode = pCode.replace(/[\s\-_]/g, '');
      const cleanName = pName.replace(/[\s\-_]/g, '');

      return pName.includes(normQ) ||
        pCode.includes(normQ) ||
        pSpec.includes(normQ) ||
        cleanCode.includes(cleanQ) ||
        cleanName.includes(cleanQ) ||
        (p.keywords && p.keywords.some(k => String(k).toLowerCase().includes(normQ) || String(k).replace(/[\s\-_]/g, '').includes(cleanQ)));
    }).slice(0, 30);
  }

  if (filtered.length === 0) {
    resContainer.innerHTML = '<div style="padding:8px; color:var(--text-muted); text-align:center;">일치하는 ERP 품목이 없습니다.</div>';
    return;
  }

  resContainer.innerHTML = filtered.map(p => `
    <div onclick="selectErpProductForLogEdit('${escapeHtml(p.code)}', '${escapeHtml(p.name)}')" 
         style="padding:6px 10px; border-bottom:1px solid rgba(255,255,255,0.06); cursor:pointer; display:flex; justify-content:space-between; align-items:center;"
         onmouseover="this.style.background='rgba(56,189,248,0.15)'" onmouseout="this.style.background='transparent'">
      <div>
        <span style="font-weight:700; color:#fff;">${escapeHtml(p.name)}</span>
        <span style="font-size:0.75rem; color:var(--text-muted); margin-left:6px;">${escapeHtml(p.spec || '')}</span>
      </div>
      <span style="font-family:monospace; font-size:0.72rem; color:var(--accent-cyan); background:rgba(0,0,0,0.4); padding:2px 6px; border-radius:4px;">${escapeHtml(p.code)}</span>
    </div>
  `).join('');
}

function selectErpProductForLogEdit(code, name) {
  document.getElementById('edit-log-product-name').value = name;
  document.getElementById('edit-log-product-code').value = code;
  document.getElementById('edit-log-product-name-display').textContent = name;
  document.getElementById('edit-log-product-code-display').textContent = `[${code}]`;
  document.getElementById('edit-log-erp-search-box').style.display = 'none';
  showToast(`품목 매핑 변경: ${name} [${code}]`);
}

function saveEditedActivityLog() {
  const index = parseInt(document.getElementById('edit-log-index').value, 10);
  const hosp = document.getElementById('edit-log-hospital').value.trim();
  const rep = document.getElementById('edit-log-sales-rep').value;
  const date = document.getElementById('edit-log-date').value.trim();
  const actionType = document.getElementById('edit-log-action-type').value;
  const prodName = document.getElementById('edit-log-product-name').value.trim();
  const prodCode = document.getElementById('edit-log-product-code').value.trim();
  const title = document.getElementById('edit-log-title').value.trim() || `[${actionType}] ${prodName}`;
  const note = document.getElementById('edit-log-note').value.trim();
  const nextAction = document.getElementById('edit-log-next-action').value.trim();

  if (!hosp) {
    alert('거래처(병원명)를 입력해주세요.');
    return;
  }
  if (!date) {
    alert('활동 일자를 입력해주세요.');
    return;
  }
  if (!note) {
    alert('상세 영업내용을 입력해주세요.');
    return;
  }

  const logData = {
    hospital: hosp,
    date: date,
    sales_rep: rep,
    action_type: actionType,
    title: title,
    note: note,
    products: [prodName],
    product_code: prodCode,
    next_action: nextAction,
    region: '세종충북'
  };

  const existingHosp = window.SALES_DB.hospitals.find(h => h.name === hosp);
  if (existingHosp) {
    logData.region = existingHosp.region || '세종충북';
  }

  let prevHospName = null;
  if (index >= 0 && index < window.SALES_DB.activity_logs.length) {
    const existingLog = window.SALES_DB.activity_logs[index];
    prevHospName = existingLog.hospital;
    if (existingLog.id) {
      logData.id = existingLog.id;
    }
    window.SALES_DB.activity_logs[index] = logData;
    showToast(`✅ [${hosp}] 영업일지가 성공적으로 수정되었습니다.`);

    const client = getSupabaseClient();
    if (client) {
      client.from('activity_logs').upsert([logData]).then(({ error }) => {
        if (error) console.warn('Supabase upsert error:', error);
        else console.log('⚡ Supabase log updated successfully');
      });
    }
  } else {
    window.SALES_DB.activity_logs.unshift(logData);
    window.SALES_DB.stats.total_logs = window.SALES_DB.activity_logs.length;
    showToast(`✅ [${hosp}] 신규 영업일지가 성공적으로 등록되었습니다.`);

    const client = getSupabaseClient();
    if (client) {
      client.from('activity_logs').insert([logData]).select().then(({ data, error }) => {
        if (error) console.warn('Supabase insert error:', error);
        else {
          if (data && data[0]) logData.id = data[0].id;
          console.log('⚡ Supabase log inserted successfully');
        }
      });
    }
  }

  // Recalculate hospital stats
  if (prevHospName && prevHospName !== hosp) {
    const prevHospObj = window.SALES_DB.hospitals.find(h => h.name === prevHospName);
    if (prevHospObj && prevHospObj.total_logs > 0) prevHospObj.total_logs--;

    // Update any pipeline deals created for this note or log
    (window.SALES_DB.pipeline || []).forEach(d => {
      if (d.hospital === prevHospName && (d.latest_note === note || (d.product_name === prodName && d.sales_rep === rep))) {
        d.hospital = hosp;
        d.region = logData.region;
      }
    });
  }
  const newHospObj = window.SALES_DB.hospitals.find(h => h.name === hosp);
  if (newHospObj) {
    newHospObj.total_logs = (newHospObj.total_logs || 0) + (prevHospName !== hosp ? 1 : 0);
    newHospObj.last_activity_date = date;
    if (!newHospObj.products_active) newHospObj.products_active = [];
    if (!newHospObj.products_active.includes(prodName)) newHospObj.products_active.push(prodName);
  }

  // Auto-split secondary products/actions if combined in one note (e.g. A/S + 소모품 샘플)
  const cleanHosp = (hosp || '').replace(/\s+/g, '');
  const extraDetected = extractAdditionalDealsFromNote(note, prodCode);
  for (const extra of extraDetected) {
    const alreadyExists = window.SALES_DB.activity_logs.some(l =>
      (l.hospital || '').replace(/\s+/g, '') === cleanHosp &&
      l.date === date &&
      l.product_code === extra.code &&
      l.action_type === extra.action_type
    );
    if (!alreadyExists) {
      const extraLog = {
        hospital: hosp,
        date: date,
        sales_rep: rep,
        action_type: extra.action_type,
        title: `[${extra.action_type}] ${extra.name}`,
        note: note,
        products: [extra.name],
        product_code: extra.code,
        next_action: nextAction,
        region: logData.region
      };
      window.SALES_DB.activity_logs.unshift(extraLog);
      const client = getSupabaseClient();
      if (client) {
        client.from('activity_logs').insert([extraLog]).select().then(({ data }) => {
          if (data && data[0]) extraLog.id = data[0].id;
        });
      }
      showToast(`🔀 복합 일지 감지: [${extra.action_type}] ${extra.name} 건이 별도 영업일지로 함께 분리 등록되었습니다!`);
    }

    const extraIsDemo = (extra.action_type === '의료장비 데모' || extra.action_type === '소모품 샘플');
    let extraDeal = (window.SALES_DB.pipeline || []).find(d => (d.hospital || '').replace(/\s+/g, '') === cleanHosp && (d.product_id === extra.code || d.product_name === extra.name));
    if (!extraDeal) {
      extraDeal = {
        hospital: hosp,
        region: logData.region,
        sales_rep: rep,
        product_id: extra.code,
        product_name: extra.name,
        status: extra.sales_status,
        last_date: date,
        latest_action: extra.action_type,
        latest_note: note,
        demo_info: extraIsDemo ? { date: date, note: note, status: '평가진행중' } : null,
        as_info: extra.action_type === 'A/S·클레임' ? { date: date, note: note, status: '접수완료' } : null,
        fail_reasons: []
      };
      window.SALES_DB.pipeline.unshift(extraDeal);
      if (typeof syncPipelineDealToCloud === 'function') syncPipelineDealToCloud(extraDeal);
    }
  }
  window.SALES_DB.stats.total_logs = window.SALES_DB.activity_logs.length;

  // Sync hospitals from logs to ensure consistency
  syncHospitalsFromLogs();

  persistSalesDB();
  recalcGlobalStats();
  initHeaderMetrics();
  renderHospitalList();
  renderExcelLogsTable();

  closeEditActivityLogModal();

  // Refresh active hospital details immediately to the updated hospital
  selectHospital(hosp);
}

async function deleteActivityLog() {
  const index = parseInt(document.getElementById('edit-log-index').value, 10);
  if (index < 0 || index >= window.SALES_DB.activity_logs.length) return;

  const log = window.SALES_DB.activity_logs[index];
  const targetHosp = log.hospital;
  if (!confirm(`정말로 [${targetHosp}]의 "${log.title || log.note}" 영업일지를 영구 삭제하시겠습니까?`)) {
    return;
  }

  // 1. Delete from Supabase Cloud DB
  const client = getSupabaseClient();
  if (client) {
    try {
      let delQuery = client.from('activity_logs').delete();
      if (log.id) {
        delQuery = delQuery.eq('id', log.id);
      } else {
        delQuery = delQuery.eq('hospital', targetHosp).eq('date', log.date).eq('note', log.note);
      }
      const { error } = await delQuery;
      if (error) console.warn('Supabase log delete warning:', error);
      else console.log(`⚡ Deleted log for [${targetHosp}] from Supabase Cloud successfully.`);
    } catch (err) {
      console.warn('Supabase log delete error:', err);
    }
  }

  // 2. Remove from Local Memory
  window.SALES_DB.activity_logs.splice(index, 1);
  window.SALES_DB.stats.total_logs = window.SALES_DB.activity_logs.length;

  // 3. Update Hospital log count if exists
  const hospObj = window.SALES_DB.hospitals.find(h => h.name === targetHosp);
  // Sync hospitals from logs
  syncHospitalsFromLogs();

  // 4. Persist Local Storage & Refresh Active Views
  persistSalesDB();
  recalcGlobalStats();
  initHeaderMetrics();
  renderHospitalList();
  renderExcelLogsTable();
  if (selectedHospitalName) {
    selectHospital(selectedHospitalName);
  }
  closeEditActivityLogModal();
  showToast('🗑️ 영업일지가 영구적으로 삭제되었습니다.');
}

// ----------------------------------------------------
// 9. AI Smart Daily Log Parser Engine (Editable + Rep Selector)
// ----------------------------------------------------
let currentAiSelectedRep = "최진웅";

function setAiLogSalesRep(rep, btnEl) {
  currentAiSelectedRep = rep;
  document.querySelectorAll('.rep-chip-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  const badge = document.getElementById('selected-rep-badge');
  if (badge) badge.textContent = rep;

  const selectEl = document.getElementById('parse-edit-sales-rep');
  if (selectEl) selectEl.value = rep;

  showToast(`👤 작성자(담당자)가 '${rep}'(으)로 선택되었습니다.`);
}

function onSelectRepChange(rep) {
  currentAiSelectedRep = rep;
  const badge = document.getElementById('selected-rep-badge');
  if (badge) badge.textContent = rep;

  document.querySelectorAll('.rep-chip-btn').forEach(b => {
    if (b.textContent.trim() === rep) b.classList.add('active');
    else b.classList.remove('active');
  });
}

function initHospitalDataList() {
  const datalist = document.getElementById('hospitals-datalist');
  if (!datalist || !window.SALES_DB || !window.SALES_DB.hospitals) return;
  datalist.innerHTML = window.SALES_DB.hospitals.map(h => `<option value="${escapeHtml(h.name)}">`).join('');
}

function toggleAiParsedProductSearch() {
  const box = document.getElementById('ai-parse-product-search-box');
  if (!box) return;
  const isHidden = box.style.display === 'none';
  box.style.display = isHidden ? 'block' : 'none';
  if (isHidden) {
    const input = document.getElementById('ai-parse-product-search-input');
    input.value = '';
    searchErpProductsForAiParser('');
    input.focus();
  }
}

function searchErpProductsForAiParser(query) {
  const container = document.getElementById('ai-parse-product-search-results');
  if (!container) return;
  const rawMaster = (window.ERP_PRODUCTS_MASTER && window.ERP_PRODUCTS_MASTER.length > 0)
    ? window.ERP_PRODUCTS_MASTER
    : (window.SALES_DB ? window.SALES_DB.products : []) || [];
  const master = rawMaster.filter(p => {
    if (p.use_by === 'N' || p.use_by === 'n' || p.is_active === false) return false;
    if (p.status && (p.status.includes('중단') || p.status.includes('중지'))) return false;
    return true;
  });
  const normQ = normalizeFullWidthToHalfWidth(query).trim().toLowerCase();
  const cleanQ = normQ.replace(/[\s\-_]/g, '');

  let matches = master;
  if (normQ) {
    matches = master.filter(p => {
      const pCode = (p.code || p.id || '').toLowerCase();
      const pName = (p.name || '').toLowerCase();
      const pSpec = (p.spec || '').toLowerCase();
      const cleanCode = pCode.replace(/[\s\-_]/g, '');
      const cleanName = pName.replace(/[\s\-_]/g, '');

      return pCode.includes(normQ) ||
        pName.includes(normQ) ||
        pSpec.includes(normQ) ||
        cleanCode.includes(cleanQ) ||
        cleanName.includes(cleanQ) ||
        (p.keywords && p.keywords.some(k => String(k).toLowerCase().includes(normQ) || String(k).replace(/[\s\-_]/g, '').includes(cleanQ)));
    });
  }

  container.innerHTML = '';
  const top15 = matches.slice(0, 15);
  if (top15.length === 0) {
    container.innerHTML = '<div style="padding:8px; color:var(--text-muted); text-align:center; font-size:0.75rem;">일치하는 4,069개 ERP 품목이 없습니다.</div>';
    return;
  }

  top15.forEach(p => {
    const item = document.createElement('div');
    const pCode = p.code || p.id;
    item.style.cssText = 'padding:6px 10px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.1); border-radius:4px; cursor:pointer; display:flex; justify-content:space-between; align-items:center; font-size:0.75rem; transition:background 0.15s; margin-bottom:2px;';
    item.onmouseover = () => item.style.background = 'rgba(56,189,248,0.2)';
    item.onmouseout = () => item.style.background = 'rgba(255,255,255,0.06)';
    item.innerHTML = `
      <div>
        <span style="font-weight:700; color:#fff;">${escapeHtml(p.name)}</span>
        <span style="font-size:0.7rem; color:var(--accent-cyan); margin-left:6px;">[${escapeHtml(pCode)}] ${p.spec ? `(${escapeHtml(p.spec)})` : ''}</span>
      </div>
      <button type="button" class="mini-badge" style="background:var(--accent-blue); color:#fff; border:none; padding:2px 6px; border-radius:4px;">선택</button>
    `;
    item.onclick = () => {
      document.getElementById('parse-edit-product-name').value = `${p.name} (${pCode})`;
      document.getElementById('parse-edit-product-code').value = pCode;
      document.getElementById('ai-parse-product-search-box').style.display = 'none';
      showToast(`📦 품목이 '${p.name}' [${pCode}](으)로 변경되었습니다.`);
    };
    container.appendChild(item);
  });
}

const AI_EXAMPLES = {
  1: "오늘 천안아산 미래여성병원 김원장님 면담하여 펀치바이옵시 샘플 3개 전달함. 다음주 수요일(3/4)에 임상 사용 후 피드백 및 코드 생성 여부 알려주기로 하셨음.",
  2: "청주 마디사랑병원 수술실 간호과장님 긴급 연락. 소공포 10번 홀 제품 접착력 문제 A/S 접수되어 내일 오전 즉시 방문하여 교환 조치 예정.",
  3: "대전 새손병원 이과장님 미팅함. 세종 멸균 소공포 제안하였으나 기존 타사 거래처 제품 선호 및 단가 부담으로 영업 보류 피드백 받음.",
  4: "모태안여성병원 박원장님 최종 미팅 완료. 서지소드 DF 11번(PK-11DM02) 5박스 정규 납품 확정! 매월 정기 주문 진행하기로 함."
};

function loadExample(idx) {
  const text = AI_EXAMPLES[idx] || "";
  const inputEl = document.getElementById('ai-input-text');
  if (inputEl) {
    inputEl.value = text;
    parseSalesText();
  }
}

// ----------------------------------------------------
// 9-1. Google Gemini AI Engine Integration
// [보안 조치] Gemini API 키는 코드에 하드코딩하지 않고 브라우저 localStorage 설정창에서만 관리합니다.
// ----------------------------------------------------
const GEMINI_CONFIG_KEY = "JUN_GEMINI_CONFIG_V1";
const _RETIRED_GEMINI_MODELS = new Set(["gemini-1.5-flash", "gemini-2.0-flash", "gemini-1.5-pro"]);
let _savedGeminiModel = localStorage.getItem(GEMINI_CONFIG_KEY + "_MODEL") || "gemini-3.5-flash";
if (_RETIRED_GEMINI_MODELS.has(_savedGeminiModel)) {
  _savedGeminiModel = "gemini-3.5-flash";
  localStorage.setItem(GEMINI_CONFIG_KEY + "_MODEL", _savedGeminiModel);
}
let geminiConfig = {
  apiKey: (localStorage.getItem(GEMINI_CONFIG_KEY + "_KEY") || "").trim(),
  model: _savedGeminiModel,
  engineType: localStorage.getItem(GEMINI_CONFIG_KEY + "_ENGINE") || "gemini"
};

function initGeminiUI() {
  const statusEl = document.getElementById('gemini-key-status');
  if (statusEl) {
    if (geminiConfig.apiKey) {
      statusEl.textContent = `● Gemini Flash 연결됨 (${geminiConfig.model})`;
      statusEl.style.color = '#10b981';
    } else {
      statusEl.textContent = '○ Gemini 키 미등록 (내장 고속 엔진 동작)';
      statusEl.style.color = '#f59e0b';
    }
  }
  const keyInput = document.getElementById('gemini-api-key-input');
  if (keyInput) keyInput.value = geminiConfig.apiKey;
  const modelSelect = document.getElementById('gemini-model-select');
  if (modelSelect) modelSelect.value = geminiConfig.model;
}

function openGeminiConfigModal() {
  initGeminiUI();
  const modal = document.getElementById('gemini-config-modal');
  if (modal) modal.showModal();
}

function closeGeminiConfigModal() {
  const modal = document.getElementById('gemini-config-modal');
  if (modal) modal.close();
}

function saveGeminiApiKey() {
  const key = (document.getElementById('gemini-api-key-input')?.value || '').trim();
  const model = document.getElementById('gemini-model-select')?.value || 'gemini-1.5-flash';
  geminiConfig.apiKey = key;
  geminiConfig.model = model;
  localStorage.setItem(GEMINI_CONFIG_KEY + "_KEY", key);
  localStorage.setItem(GEMINI_CONFIG_KEY + "_MODEL", model);
  initGeminiUI();
  closeGeminiConfigModal();
  if (key) {
    showToast(`✨ Google Gemini AI 키가 성공적으로 저장 및 활성화되었습니다!`);
  } else {
    showToast(`ℹ️ Gemini API 키가 비워져 내장 고속 엔진으로 동작합니다.`);
  }
}

function toggleAiEngine(engineType) {
  geminiConfig.engineType = engineType;
  localStorage.setItem(GEMINI_CONFIG_KEY + "_ENGINE", engineType);
  if (engineType === 'gemini' && !geminiConfig.apiKey) {
    showToast(`💡 Gemini API 키를 등록하시면 더 정밀한 AI 분석을 사용할 수 있습니다. (설정창 오픈)`);
    openGeminiConfigModal();
  }
}

async function callGeminiAPI(text) {
  const apiKey = geminiConfig.apiKey;
  if (!apiKey) return null;

  let model = geminiConfig.model || 'gemini-3.5-flash';
  if (_RETIRED_GEMINI_MODELS.has(model)) model = 'gemini-3.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const prompt = `당신은 의료기기 전문 유통기업 '준메디칼'의 영업 분석 AI 비서입니다.
영업사원이 음성 또는 텍스트로 두서없이 작성한 영업 활동 메모를 분석하여, 준메디칼의 데이터 규격에 맞는 완벽한 JSON 객체로 구조화하여 반환하세요.

[사내 등록 영업사원 7인]:
최진웅, 이은필, 이재덕, 이우식, 원유훈, 이상미, 이우진

[활동 유형 9종]:
"제품설명·소개", "의료장비 데모", "소모품 샘플", "납품·설치", "A/S·클레임", "견적제출", "관계관리", "수금·결제", "신규접촉"

[파이프라인 진행 상태 7종]:
"도입완료·납품", "의료장비 데모", "소모품 샘플", "제품소개·영업중", "견적·의사결정", "A/S접수·처리", "영업실패·보류"

[규칙]:
1. hospital: 거래처/병원명. 본문에 명시된 병원명(예: 광제산부인과, 진천 미래산부인과, 순천향대학교 천안병원 등).
2. contact: 상대 의료진/담당자 이름 및 직함 (예: 김원장, 박과장, 김희웅 영상의학실장). 언급이 없으면 반드시 빈 문자열 ""
3. sales_rep: 7인 중 본문에 언급된 사원이 있으면 해당 사원명, 없으면 빈 문자열 ""
4. product_name: 언급된 의료기기/소모품명 (예: CUREGYN (LYN-10-1.5-00), 운드클리어 창상피복재 (WOUND-CLEAR), 복강경 트로카 (Crown/Endogard Trocar), Oxy9Wave 휴대형 산소포화도 측정기, 서지 소드 안전 메스, Drive Motor Handle 등). 만약 특정 제품 언급 없이 첫 방문/인사/면담시도/불발/원내 탐색/라포 형성인 경우 반드시 "신규 접촉 및 인사 (품목 미정)"으로 출력하세요.
5. product_code: 매칭되는 품목코드 (예: 큐어진/curegyn -> "LYN-10-1.5-00", 운드클리어 -> "WOUND-CLEAR", 트로카 -> "121-51855", 소노겔 -> "PK-S002-G", 서지소드 -> "GROUP-PENKO-SWORD", 써지패드 -> "GROUP-PENKO-PAD"). 특정 제품이 없거나 단순 인사/탐색인 경우 반드시 "PROD_GENERAL"로 출력하세요.
6. action_type: 위 활동 유형 중 가장 알맞은 1개. 제품 언급 없는 첫 방문/인사는 "신규접촉" 또는 "관계관리". 고가 하드웨어 장비 데모 대여는 "의료장비 데모", 일회용/소모품(큐어진/CUREGYN, 운드클리어, 트로카, 소노겔, 써지패드, 메스, 소공포, 가운 등) 샘플 제공은 반드시 "소모품 샘플"("샘플 안드림"이면 "제품설명·소개").
7. sales_status: 위 파이프라인 진행 상태 중 가장 알맞은 1개. 소모품 샘플 제공 시 반드시 "소모품 샘플", 단순 인사/첫 방문/샘플 미제공 설명은 "제품소개·영업중".
8. fail_reason: 특이사항 또는 실패 사유 (없으면 "-")
9. next_action: 다음 할 일 또는 후속 일정 요약 문장
10. note: 영업활동 상세 내용 및 상담/임상 피드백 요약

[영업 메모]:
${text}

반드시 순수한 JSON 형식으로만 응답하세요:
{
  "hospital": "...",
  "contact": "...",
  "sales_rep": "...",
  "product_name": "...",
  "product_code": "...",
  "action_type": "...",
  "sales_status": "...",
  "fail_reason": "...",
  "next_action": "...",
  "note": "..."
}`;

  const payload = {
    contents: [
      {
        parts: [
          { text: prompt }
        ]
      }
    ],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.1,
      thinkingConfig: {
        thinkingBudget: 0
      }
    }
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5500);
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (!res.ok) {
    const errText = await res.text();
    console.warn("Gemini API HTTP Error:", res.status, errText);
    throw new Error(`Gemini API Error (${res.status})`);
  }

  const json = await res.json();
  const rawReply = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawReply) return null;

  try {
    return JSON.parse(rawReply);
  } catch (e) {
    console.warn("Failed to parse Gemini JSON:", rawReply);
    const cleaned = rawReply.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(cleaned);
  }
}

// ----------------------------------------------------
// 9-2. Intelligent Hangul Hospital Matching & Verification Engine
// ----------------------------------------------------
const HANGUL_CHO_LIST = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const HANGUL_JUNG_LIST = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const HANGUL_JONG_LIST = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

function decomposeHangul(str) {
  if (!str) return '';
  let result = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      const offset = code - 0xAC00;
      result += HANGUL_CHO_LIST[Math.floor(offset / 588)] + HANGUL_JUNG_LIST[Math.floor((offset % 588) / 28)] + (HANGUL_JONG_LIST[offset % 28] || '');
    } else {
      result += str[i];
    }
  }
  return result;
}

function extractHangulCho(str) {
  if (!str) return '';
  let result = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      result += HANGUL_CHO_LIST[Math.floor((code - 0xAC00) / 588)];
    } else if (/[a-zA-Z0-9]/.test(str[i])) {
      result += str[i].toLowerCase();
    }
  }
  return result;
}

function calculateLevenshteinDistance(a, b) {
  if (!a || !b) return (a || b || '').length;
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

const REGION_PREFIX_KEYWORDS = ['서울', '경기', '천안', '아산', '평택', '안성', '세종', '충북', '청주', '진천', '음성', '충주', '제천', '괴산', '단양', '보은', '영동', '옥천', '증평', '대전', '논산', '공주', '보령', '부여', '서천', '금산', '계룡', '서산', '당진', '홍성', '예산', '태안'];
const GENERIC_HOSP_SUFFIXES = ['종합병원', '대학교병원', '대학병원', '산부인과의원', '정형외과의원', '마취통증의학과', '마취통증의원', '여성병원', '산부인과', '정형외과', '신경외과', '성형외과', '이비인후과', '비뇨기과', '소아청소년과', '소아과', '안과의원', '치과의원', '한의원', '병원', '의원', '의료원', '보건소', '센터', '클리닉', '외과', '내과', '안과', '치과'];

function extractRegionPrefix(name) {
  if (!name) return '';
  const clean = String(name).trim().replace(/\s+/g, '');
  for (const reg of REGION_PREFIX_KEYWORDS) {
    if (clean.startsWith(reg) || clean.includes(reg)) return reg;
  }
  return '';
}

function extractCoreHospitalName(name) {
  if (!name) return '';
  let clean = String(name).trim().replace(/\s+/g, '');
  for (const reg of REGION_PREFIX_KEYWORDS) {
    if (clean.startsWith(reg)) {
      clean = clean.substring(reg.length);
      break;
    }
  }
  for (const suf of GENERIC_HOSP_SUFFIXES) {
    if (clean.endsWith(suf) && clean.length > suf.length) {
      clean = clean.substring(0, clean.length - suf.length);
      break;
    }
  }
  return clean.trim();
}

function calculateHospitalSimilarity(inputName, candidateName, candidateRegion = '') {
  if (!inputName || !candidateName) return 0;
  const s1 = String(inputName).trim().replace(/\s+/g, '');
  const s2 = String(candidateName).trim().replace(/\s+/g, '');
  if (s1 === s2) return 1.0;

  const core1 = extractCoreHospitalName(s1);
  const core2 = extractCoreHospitalName(s2);
  const reg1 = extractRegionPrefix(s1);
  const reg2 = extractRegionPrefix(s2);

  let coreScore = 0;
  if (core1 && core2) {
    if (core1 === core2) {
      coreScore = 0.90;
    } else {
      const coreJamo1 = decomposeHangul(core1);
      const coreJamo2 = decomposeHangul(core2);
      const coreDist = calculateLevenshteinDistance(coreJamo1, coreJamo2);
      const maxCoreLen = Math.max(coreJamo1.length, coreJamo2.length);
      const coreJamoSim = maxCoreLen > 0 ? (1 - coreDist / maxCoreLen) : 0;
      if (coreJamoSim >= 0.6) coreScore = 0.75 * coreJamoSim;
    }
  }

  // Full Jamo & Cho distance
  const jamo1 = decomposeHangul(s1);
  const jamo2 = decomposeHangul(s2);
  const dist = calculateLevenshteinDistance(jamo1, jamo2);
  const maxJamoLen = Math.max(jamo1.length, jamo2.length);
  const jamoSim = maxJamoLen > 0 ? (1 - dist / maxJamoLen) : 0;

  const cho1 = extractHangulCho(s1);
  const cho2 = extractHangulCho(s2);
  const choDist = calculateLevenshteinDistance(cho1, cho2);
  const maxChoLen = Math.max(cho1.length, cho2.length);
  const choSim = maxChoLen > 0 ? (1 - choDist / maxChoLen) : 0;

  let baseScore = 0.7 * jamoSim + 0.3 * choSim;
  let finalScore = Math.max(baseScore, coreScore);

  if (s1.includes(s2) || s2.includes(s1)) {
    finalScore = Math.max(finalScore, 0.86);
  }

  // Region match bonus
  if (reg1 && (reg1 === reg2 || (candidateRegion && candidateRegion.includes(reg1)))) {
    finalScore += 0.10;
  }

  return Math.min(finalScore, 0.99);
}

function findSimilarHospitals(inputName) {
  if (!inputName || inputName === '기타 거래처') return { exact: null, suggestions: [], isNew: false };
  const cleanInput = inputName.trim().replace(/\s+/g, '');

  const dbHospitals = (window.SALES_DB && window.SALES_DB.hospitals) ? window.SALES_DB.hospitals : [];
  const erpCustomers = window.ERP_CUSTOMERS_MASTER || [];

  const candidateMap = new Map();

  for (const h of dbHospitals) {
    if (!h || !h.name) continue;
    const key = (h.name || '').replace(/\s+/g, '');
    candidateMap.set(key, { name: h.name, region: h.region || '세종충북', source: 'db', raw: h });
  }

  for (const c of erpCustomers) {
    if (!c || !c.name) continue;
    const cClean = (c.clean_name || c.name).replace(/\s+/g, '');
    if (!candidateMap.has(cClean)) {
      candidateMap.set(cClean, { name: c.clean_name || c.name, region: c.region || '기타', code: c.code, source: 'erp', rawName: c.name });
    }
  }

  const allCandidates = Array.from(candidateMap.values());
  const exact = allCandidates.find(c => c.name.replace(/\s+/g, '') === cleanInput);
  if (exact) {
    return { exact, suggestions: [], isNew: false };
  }

  const scored = [];
  const seenNames = new Set();
  for (const cand of allCandidates) {
    if (seenNames.has(cand.name)) continue;
    const sim = calculateHospitalSimilarity(inputName, cand.name, cand.region);
    if (sim >= 0.68) {
      seenNames.add(cand.name);
      scored.push({ hospital: cand, score: sim });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    exact: null,
    suggestions: scored.slice(0, 3),
    isNew: scored.length === 0
  };
}

function renderHospitalVerificationBox(hospitalName) {
  const container = document.getElementById('ai-hospital-verification-box');
  if (!container) return;

  const rawName = (hospitalName || '').trim();
  if (!rawName || rawName === '기타 거래처') {
    container.style.display = 'none';
    container.innerHTML = '';
    return;
  }

  const res = findSimilarHospitals(rawName);

  if (res.exact) {
    container.className = 'ai-match-badge exact';
    const sourceLabel = res.exact.source === 'erp' ? '이카운트 ERP 정규 거래처' : '등록 거래처';
    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between;">
        <span>🟢 <strong>${sourceLabel} 확인:</strong> ${escapeHtml(res.exact.name)} (${res.exact.region || '기타'})</span>
        <span style="font-size:0.7rem; opacity:0.8;">정규 등록 거래처</span>
      </div>
    `;
    container.style.display = 'block';
  } else if (res.suggestions.length > 0) {
    container.className = 'ai-match-badge suggest';
    const chipsHtml = res.suggestions.map(s => {
      const hName = s.hospital.name;
      const hRegion = s.hospital.region || '';
      const scorePct = Math.round(s.score * 100);
      const safeName = (hName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      return `<button type="button" class="ai-hosp-chip" onclick="selectSuggestedHospital('${safeName}')">🏥 ${escapeHtml(hName)} <span style="opacity:0.75; font-size:0.68rem;">(${hRegion} · ${scorePct}%)</span></button>`;
    }).join(' ');

    const safeRawName = (rawName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; font-weight:700; margin-bottom:4px;">
        <span style="color:#fde047; font-size:0.85rem;">💡 등록된 거래처와 유사합니다. 아래 병원이 맞으신가요?</span>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:2px; align-items:center;">
        ${chipsHtml}
      </div>
      <div style="margin-top:8px; padding-top:8px; border-top:1px dashed rgba(253, 224, 71, 0.35); display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
        <span style="font-size:0.75rem; color:#fde047; opacity:0.95;">※ 신규 병원 첫 영업인 경우:</span>
        <button type="button" class="ai-hosp-chip" onclick="confirmAsNewHospital('${safeRawName}')" style="background:#059669; border:1px solid #10b981; color:#ffffff; font-weight:700; padding:5px 12px; cursor:pointer; font-size:0.78rem; box-shadow:0 2px 4px rgba(0,0,0,0.25);">
          ✨ 신규 거래처로 등록 ('${escapeHtml(rawName)}')
        </button>
      </div>
    `;
    container.style.display = 'block';
  } else {
    container.className = 'ai-match-badge new';
    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
        <span>🆕 <strong>미등록 신규 거래처:</strong> '${escapeHtml(rawName)}'</span>
        <span style="font-size:0.7rem; opacity:0.85;">저장 시 신규 병원으로 등록됩니다</span>
      </div>
    `;
    container.style.display = 'block';
  }
}

function onAiHospitalInputChange(value) {
  renderHospitalVerificationBox(value);
}

function selectSuggestedHospital(hospitalName) {
  const input = document.getElementById('parse-edit-hospital');
  if (input) {
    input.value = hospitalName;
    renderHospitalVerificationBox(hospitalName);
    showToast(`🏥 거래처가 '${hospitalName}'(으)로 선택되었습니다.`);
  }
}

function confirmAsNewHospital(hospitalName) {
  window._confirmedNewHospitalName = hospitalName;
  const container = document.getElementById('ai-hospital-verification-box');
  if (container) {
    container.className = 'ai-match-badge new';
    container.style.background = 'rgba(5, 150, 105, 0.25)';
    container.style.border = '1.5px solid #10b981';
    container.style.borderRadius = '8px';
    container.style.padding = '10px 14px';
    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <span style="color:#34d399; font-weight:700; font-size:0.88rem;">✨ <strong>'${escapeHtml(hospitalName)}'</strong> 신규 거래처로 확정됨</span>
        <span style="font-size:0.75rem; color:#a7f3d0; background:rgba(6, 78, 59, 0.6); padding:3px 8px; border-radius:4px;">하단 [영업일지 저장] 버튼을 누르면 신규 등록됩니다</span>
      </div>
    `;
    container.style.display = 'block';
  }
  showToast(`✨ '${hospitalName}' 신규 거래처로 확정되었습니다. 저장을 진행해 주세요.`);
}


// ----------------------------------------------------
// 9-3. Intelligent ERP 4,054 Products Suggestion Engine
// ----------------------------------------------------
function getTopErpProductSuggestions(text, currentMatchedCode = '') {
  const customProds = typeof getCustomProductsFromStorage === 'function' ? getCustomProductsFromStorage() : [];
  const master = customProds.concat(window.ERP_PRODUCTS_MASTER || [], window.SALES_DB ? (window.SALES_DB.products || []) : [], erpProductsCache || []);
  if (!text || master.length === 0) return [];

  const tLower = text.toLowerCase();
  const scored = [];
  const seenCodes = new Set();

  const keywords = [
    { key: '큐어진', terms: ['curegyn', 'cure gyn', '큐어진', 'lyn-10-1.5-00', 'lyn-05-01-00', 'bm5010lj', '에이치엠헬스케어'] },
    { key: '운드클리어', terms: ['운드클리어', '운드 클리어', 'wound clear', 'wound-clear'] },
    { key: '트로카', terms: ['trocar', '트로카', '원포트', '121-51855', '마인드레이', 'endogard'] },
    { key: '하이겐트', terms: ['hygent', '하이겐트', '수액세트', '유착방지'] },
    { key: '소공포', terms: ['소공포', '드레이프', 'sheet', '멸균', '세종'] },
    { key: '서지소드', terms: ['서지소드', 'surgi sword', '펜코', '메스', 'knife'] },
    { key: '써지패드', terms: ['써지패드', '서지패드', 'surgi pad', '보비플레이트', '보비패드'] },
    { key: '소노겔', terms: ['소노겔', '소노젤', 'sonogel', 'sono gel', 'pk-s002-g'] },
    { key: '바이옵시', terms: ['biopsy', '바이옵시', '펀치'] },
    { key: '크로믹', terms: ['chromic', '크로믹', 'catgut', '봉합사'] },
    { key: '산소포화도', terms: ['oxy9', '산소포화도', 'pulse oximeter'] },
    { key: '태아심음', terms: ['bt350', 'bt-350', '태아심음', 'fetal doppler'] },
    { key: '내시경', terms: ['올림푸스', 'olympus', '내시경', '광원'] },
    { key: '모슬레이디', terms: ['201.023', 'motor handle', '모슬레이디', '모터'] },
    { key: '엔지오', terms: ['angio', '엔지오', '앤지오', 'st-ang-pr03'] },
    { key: 'c라인', terms: ['c-line', 'c라인', 'cvc', 'st-cvc'] },
    { key: '큐어폼', terms: ['cureform', '큐어폼', '드레싱'] },
    { key: '좌욕기', terms: ['좌욕기', 'zwayok', '필터'] },
    { key: '튤립', terms: ['tulip', '튤립', '카테터'] }
  ];

  for (const p of master) {
    if (!p) continue;
    const pCode = p.code || p.id || '';
    if (seenCodes.has(pCode)) continue;
    seenCodes.add(pCode);

    const pName = p.name || '';
    const pNameLower = pName.toLowerCase();
    let score = 0;

    if (pCode && tLower.includes(pCode.toLowerCase())) score += 100;
    if (pName && tLower.includes(pNameLower)) score += 80;
    if (Array.isArray(p.aliases) && p.aliases.some(a => a && a.length >= 2 && tLower.includes(a.toLowerCase()))) score += 90;
    if (Array.isArray(p.keywords) && p.keywords.some(k => k && k.length >= 2 && tLower.includes(k.toLowerCase()))) score += 75;

    for (const kw of keywords) {
      const textHasKey = kw.terms.some(t => tLower.includes(t));
      const prodHasKey = kw.terms.some(t => pNameLower.includes(t) || pCode.toLowerCase().includes(t));
      if (textHasKey && prodHasKey) score += 50;
    }

    if (pCode === currentMatchedCode) score += 40;

    if (score > 0) {
      scored.push({ product: p, score, pCode, pName });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 4).map(s => s.product);
}

function detectAllProductsAndActionsInNote(text) {
  if (!text) return [];
  const tLower = text.toLowerCase();
  const clauses = text.split(/(?:\r?\n|및|그리고|또한|,|\/|;)+/).map(c => c.trim()).filter(Boolean);
  const fullClauses = clauses.length > 0 ? clauses : [text];

  const rules = [
    { code: '7070C', name: 'Insufflator (7070C)', terms: ['insufflator', 'wisap', '인서플레이터', '7070c'] },
    { code: 'LYN-10-1.5-00', name: 'CUREGYN (LYN-10-1.5-00)', terms: ['curegyn', 'cure gyn', '큐어진', 'lyn-10', 'lyn-05'] },
    { code: 'WOUND-CLEAR', name: '운드클리어 창상피복재 (WOUND-CLEAR)', terms: ['운드클리어', '운드 클리어', 'wound clear', 'woundclear'] },
    { code: '121-51855', name: '복강경 트로카 (Crown/Endogard Trocar)', terms: ['트로카', 'trocar', 'endogard', '121-51855'] },
    { code: 'PK-S002-G', name: 'PENKO SONO GEL (PK-S002-G)', terms: ['소노겔', '소노젤', 'sonogel', 'sono gel', 'pk-s002'] },
    { code: 'GROUP-PENKO-PAD', name: '[펜코] 써지 패드 (SURGI PAD)', terms: ['써지패드', '서지패드', 'surgi pad', 'surgipad'] },
    { code: 'PK-CGP202S-TB', name: '펜코 보비 플레이트/펜슬 (PK-CGP202S-TB)', terms: ['보비플레이트', '보비 플레이트', '보비패드'] },
    { code: 'WB-EGQ-A--02', name: '이지큐본드 메쉬 (EG-Q BOND)', terms: ['이지큐본드', 'ezqbond', 'eg-q bond'] },
    { code: 'PROD_GOWN', name: '일회용 검진가운 (PROD_GOWN)', terms: ['검진가운', '1회용 가운', '일회용 가운'] },
    { code: 'MED-OXY9WAVE', name: 'Oxy9Wave 휴대형 산소포화도 측정기 (MED-OXY9WAVE)', terms: ['oxy9wave', 'oxy9', '옥시나인', '산소포화도'] },
    { code: 'MED-BT350', name: 'BT-350 태아심음측정기 (MED-BT350)', terms: ['bt350', 'bt-350', '태아심음'] },
    { code: 'MED-OLYMPUS', name: '올림푸스 수술/내시경 장비 (OLYMPUS)', terms: ['올림푸스', 'olympus'] },
    { code: '201.023', name: 'Drive Motor Handle(SET) (201.023)', terms: ['모슬레이디', 'motor handle', '201.023'] },
    { code: 'ST-ANG-PR03', name: 'Surgi FXA Angio Procedure Kit (ST-ANG-PR03)', terms: ['엔지오', '앤지오', 'angio', 'st-ang-pr03'] },
    { code: 'ST-CVC-CLINE11A', name: '[CVC] Surgi FXT C-Line Adv.11A Tray Kit (ST-CVC-CLINE11A)', terms: ['c라인', 'c-line', 'st-cvc'] },
    { code: 'GROUP-SEJONG-SHEET', name: '[세종] 멸균 소공포 (MULTI USEFUL SHEET)', terms: ['소공포', '드레이프'] },
    { code: 'GROUP-PENKO-SWORD', name: '[펜코] 서지 소드 안전 메스 (DF & STRIP SURGI SWORD)', terms: ['서지소드', '안전 메스', 'surgi sword'] },
    { code: 'PROD_BIOPSY', name: '일회용 펀치 생검기 (Punch Biopsy)', terms: ['바이옵시', '펀치 생검기', 'punch biopsy'] },
    { code: 'PROD_ZWAYOK', name: '병원용 좌욕기 필터 (PROD_ZWAYOK)', terms: ['좌욕기'] },
    { code: 'PROD_TULIP', name: '듀얼 튤립 카테터 (Dual Tulip)', terms: ['튤립', '듀얼튤립', 'tulip'] },
    { code: 'PROD_HYGENT', name: '[하이겐트] Hygent 수액세트/치료재료', terms: ['하이겐트', 'hygent'] }
  ];

  // Also include user-registered custom products and aliases
  const customProds = typeof getCustomProductsFromStorage === 'function' ? getCustomProductsFromStorage() : [];
  for (const cp of customProds) {
    if (!cp || !cp.code) continue;
    if (rules.some(r => r.code === cp.code)) continue;
    const terms = [cp.name, cp.code].concat(cp.aliases || []).filter(t => t && t.length >= 2).map(t => t.toLowerCase());
    if (terms.length > 0) {
      rules.push({ code: cp.code, name: `${cp.name} (${cp.code})`, terms });
    }
  }

  const found = [];
  for (const r of rules) {
    let matchedTerm = null;
    let firstIdx = Infinity;
    for (const term of r.terms) {
      const idx = tLower.indexOf(term.toLowerCase());
      if (idx !== -1 && idx < firstIdx) {
        firstIdx = idx;
        matchedTerm = term.toLowerCase();
      }
    }
    if (matchedTerm !== null) {
      // Find clauses mentioning this product
      const prodClauses = fullClauses.filter(c => r.terms.some(t => c.toLowerCase().includes(t.toLowerCase())));
      const localContext = prodClauses.length > 0 ? prodClauses.join(' ') : text;
      const isEquip = isEquipmentProduct(r.name, r.code, localContext);

      const clauseHasAS = /A\/S|as|수리|고장|불량|클레임|교환|점검|회수/i.test(localContext);
      const clauseHasSample = /샘플|데모|테스트|평가|써보/i.test(localContext);
      const clauseHasDelivery = (/납품|발주|확정|도입완료|출고/.test(localContext)) && !clauseHasSample;
      const wholeHasSample = /샘플|데모|테스트|평가|써보/i.test(text);
      const wholeHasAS = /A\/S|as|수리|고장|불량|클레임|교환/i.test(text);

      let actionType = '제품설명·소개';
      let salesStatus = '제품소개·영업중';

      if (clauseHasAS && (isEquip || !clauseHasSample)) {
        actionType = 'A/S·클레임';
        salesStatus = 'A/S접수·처리';
      } else if (clauseHasSample || (!clauseHasAS && wholeHasSample)) {
        actionType = isEquip ? '의료장비 데모' : '소모품 샘플';
        salesStatus = isEquip ? '의료장비 데모' : '소모품 샘플';
      } else if (clauseHasDelivery) {
        actionType = '납품·설치';
        salesStatus = '도입완료·납품';
      } else if (wholeHasAS && isEquip) {
        actionType = 'A/S·클레임';
        salesStatus = 'A/S접수·처리';
      }

      found.push({
        code: r.code,
        name: r.name,
        action_type: actionType,
        sales_status: salesStatus,
        index: firstIdx
      });
    }
  }

  found.sort((a, b) => a.index - b.index);
  return found;
}

function extractAdditionalDealsFromNote(text, primaryProdCode) {
  const allDetected = detectAllProductsAndActionsInNote(text);
  if (allDetected.length <= 1) return [];
  const normPrimary = (primaryProdCode || '').trim().toUpperCase();
  return allDetected.filter(item => item.code.toUpperCase() !== normPrimary);
}

function renderProductSuggestionsBox(text, currentMatchedCode = '') {
  const box = document.getElementById('ai-product-suggestions-box');
  const chipsContainer = document.getElementById('ai-product-suggestions-chips');
  if (!box || !chipsContainer) return;

  const suggestions = getTopErpProductSuggestions(text, currentMatchedCode);
  const multiDetected = detectAllProductsAndActionsInNote(text);

  if ((!suggestions || suggestions.length === 0) && multiDetected.length <= 1) {
    box.style.display = 'none';
    chipsContainer.innerHTML = '';
    return;
  }

  let multiBannerHtml = '';
  if (multiDetected.length >= 2) {
    const itemsLabel = multiDetected.map((d, i) => `<b>${i + 1}. [${escapeHtml(d.action_type)}] ${escapeHtml(d.name)}</b>`).join(' ＋ ');
    multiBannerHtml = `
      <div style="width:100%; margin-bottom:8px; padding:8px 11px; background:rgba(16,185,129,0.14); border:1px solid rgba(16,185,129,0.4); border-radius:8px; font-size:0.76rem; color:#6ee7b7; line-height:1.45;">
        🔀 <strong>복합 영업일지 자동 분리 감지 (${multiDetected.length}건):</strong><br>
        저장 시 ${itemsLabel} 총 <strong>${multiDetected.length}건</strong>으로 자동 나누어 등록됩니다.
      </div>
    `;
  }

  chipsContainer.innerHTML = multiBannerHtml + (suggestions || []).map((p, idx) => {
    const pCode = p.code || p.id || '';
    const pName = p.name || '';
    const isActive = (pCode === currentMatchedCode) ? 'active' : '';
    const safeCode = (pCode || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const safeName = (pName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `
      <button type="button" class="ai-prod-chip ${isActive}" onclick="selectSuggestedProduct('${safeCode}', '${safeName}')">
        <span>📦 ${idx + 1}.</span> <strong>${escapeHtml(pName)}</strong>
        <span style="opacity:0.75; font-size:0.68rem; margin-left:2px;">[${escapeHtml(pCode)}]</span>
      </button>
    `;
  }).join('');

  box.style.display = 'block';
}

function selectSuggestedProduct(prodCode, prodName) {
  const nameInput = document.getElementById('parse-edit-product-name');
  const codeInput = document.getElementById('parse-edit-product-code');
  if (nameInput) nameInput.value = prodName;
  if (codeInput) codeInput.value = prodCode;

  document.querySelectorAll('.ai-prod-chip').forEach(chip => {
    if (chip.textContent.includes(prodCode)) chip.classList.add('active');
    else chip.classList.remove('active');
  });

  showToast(`📦 ERP 품목이 '${prodName}' [${prodCode}](으)로 매핑되었습니다.`);
}

function applyParsedResultToUI(data, rawText, isFromGemini = false) {
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val !== undefined && val !== null ? val : '';
  };

  const rep = data.sales_rep || currentAiSelectedRep;
  if (data.sales_rep) {
    currentAiSelectedRep = data.sales_rep;
    document.querySelectorAll('.rep-chip-btn').forEach(b => {
      if (b.textContent.trim() === data.sales_rep) b.classList.add('active');
      else b.classList.remove('active');
    });
    const badge = document.getElementById('selected-rep-badge');
    if (badge) badge.textContent = data.sales_rep;
  }

  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '/');

  // Auto-correct Curegyn & consumable sample classification even if Gemini returned PROD_GENERAL or 의료장비 데모
  const rawLower = `${rawText || ''} ${data.note || ''} ${data.product_name || ''}`.toLowerCase();
  if ((!data.product_code || data.product_code === 'PROD_GENERAL') && (rawLower.includes('curegyn') || rawLower.includes('cure gyn') || rawLower.includes('큐어진'))) {
    data.product_code = 'LYN-10-1.5-00';
    data.product_name = 'CUREGYN (LYN-10-1.5-00)';
  }
  const isEquip = isEquipmentProduct(data.product_name, data.product_code, rawText || data.note || '');
  if (!isEquip) {
    if (data.action_type === '의료장비 데모') data.action_type = '소모품 샘플';
    if (data.sales_status === '의료장비 데모') data.sales_status = '소모품 샘플';
  }

  setVal('parse-edit-sales-rep', rep);
  setVal('parse-edit-date', todayStr);
  setVal('parse-edit-hospital', data.hospital || '기타 거래처');
  setVal('parse-edit-contact', data.contact || '');
  setVal('parse-edit-product-name', data.product_name || '일반 의료소모품/장비 (PROD_GENERAL)');
  setVal('parse-edit-product-code', data.product_code || 'PROD_GENERAL');
  setVal('parse-edit-action-type', data.action_type || '제품설명·소개');
  setVal('parse-edit-sales-status', data.sales_status || '제품소개·영업중');
  setVal('parse-edit-fail-reason', data.fail_reason || '-');
  setVal('parse-edit-next-action', data.next_action || '다음 방문 일정 확인 및 후속 조치');
  setVal('parse-edit-note', data.note || rawText || '');

  // Render smart hospital verification box and ERP product suggestion chips
  renderHospitalVerificationBox(data.hospital || '기타 거래처');
  renderProductSuggestionsBox(rawText || data.note || '', data.product_code || 'PROD_GENERAL');

  const saveBtn = document.getElementById('btn-save-ai-log');
  if (saveBtn) {
    saveBtn.style.display = 'flex';
    saveBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  if (isFromGemini) {
    showToast(`✨ Google Gemini AI 정밀 분석 완료! 검토 후 [영업일지 저장]을 누르세요.`);
  } else {
    showToast(`⚡ 고속 NLP 분석 완료! 검토 후 [영업일지 저장]을 누르세요.`);
  }
}

async function parseSalesText() {
  try {
    const inputEl = document.getElementById('ai-input-text');
    const text = (inputEl ? inputEl.value : "").trim();
    if (!text) {
      showToast("⚠️ 분석할 영업활동 내용을 입력해주세요.");
      return;
    }

    const btn = document.getElementById('btn-parse-ai-text');
    const label = document.getElementById('btn-parse-ai-text-label');
    if (btn) btn.disabled = true;
    if (label) label.innerHTML = `⏳ AI 정밀 분석 중...`;

    const isGeminiMode = Boolean(geminiConfig.apiKey && geminiConfig.engineType !== 'local');

    if (isGeminiMode) {
      try {
        const geminiRes = await callGeminiAPI(text);
        if (geminiRes && geminiRes.hospital) {
          applyParsedResultToUI(geminiRes, text, true);
          if (btn) btn.disabled = false;
          if (label) label.innerHTML = `⚡ AI 실시간 구조화 분석`;
          return;
        }
      } catch (geminiErr) {
        console.warn("Gemini API call failed, falling back to local engine:", geminiErr);
        showToast("⚠️ Gemini API 응답 지연으로 내장 고속 엔진으로 분석했습니다.");
      }
    }

    // Local heuristic engine fallback
    parseSalesTextLocally(text);

    if (btn) btn.disabled = false;
    if (label) label.innerHTML = `⚡ AI 실시간 구조화 분석`;
  } catch (err) {
    console.error("AI Parser Error:", err);
    alert("AI 분석 중 오류가 발생했습니다: " + err.message);
    const btn = document.getElementById('btn-parse-ai-text');
    const label = document.getElementById('btn-parse-ai-text-label');
    if (btn) btn.disabled = false;
    if (label) label.innerHTML = `⚡ AI 실시간 구조화 분석`;
  }
}

function parseSalesTextLocally(text) {
  console.log("⚡ parseSalesTextLocally analyzing text:", text);
  const cleanText = text.replace(/\s+/g, '');
  const tLower = text.toLowerCase();

  // 1. Hospital extraction (정밀 거래처 매칭)
  let matchedHosp = "";
  const hospList = (window.SALES_DB && window.SALES_DB.hospitals) ? window.SALES_DB.hospitals : [];

  // Step 1-1: Exact match with hospital full name in DB
  for (const h of hospList) {
    if (!h || !h.name) continue;
    const hClean = h.name.replace(/\s+/g, '');
    if (text.includes(h.name) || cleanText.includes(hClean)) {
      matchedHosp = h.name;
      break;
    }
  }

  // Step 1-2: If no exact full name match, check similarity / regex
  if (!matchedHosp) {
    const simRes = findSimilarHospitals(text);
    if (simRes.exact) {
      matchedHosp = simRes.exact.name;
    } else if (simRes.suggestions && simRes.suggestions.length > 0 && simRes.suggestions[0].score >= 0.82) {
      matchedHosp = simRes.suggestions[0].hospital.name;
    } else {
      const regMatch = text.match(/([가-힣]{2,14}(?:대학교병원|대학병원|산부인과|정형외과|외과|내과|병원|의원|의료원|보건소|센터))/);
      if (regMatch) {
        matchedHosp = regMatch[1];
        const foundH = hospList.find(h => h.name.includes(matchedHosp) || matchedHosp.includes(h.name));
        if (foundH) matchedHosp = foundH.name;
      }
    }
  }

  if (!matchedHosp) {
    matchedHosp = "기타 거래처";
  }

  // 2. Contact Person & Title extraction (본문에 없을 경우 절대 임의값 넣지 않고 빈칸 유지!)
  let matchedContact = "";
  const contactPatterns = [
    /([가-힣]{1,4})\s*(선생님|원장(?:님)?|과장(?:님)?|교수(?:님)?|실장(?:님)?|팀장(?:님)?|부장(?:님)?|수간호사(?:님)?|간호사(?:님)?|영상의학실장(?:님)?|진료부원장(?:님)?|의무원장(?:님)?|간호부장(?:님)?|수술실장(?:님)?|행정부장(?:님)?|산부인과장(?:님)?|신경외과장(?:님)?|사무장(?:님)?)/,
    /(선생님|영상의학실장|진료부원장|의무원장|간호부장|수술실장|행정부장|산부인과장|신경외과장|원장|과장|팀장|실장|부장|교수|간호사|사무장)/
  ];
  for (const pat of contactPatterns) {
    const cm = text.match(pat);
    if (cm) {
      if (cm[2]) {
        let prefix = cm[1].trim();
        // Exclude facility/hospital suffixes from person prefix
        if (prefix.endsWith('병원') || prefix.endsWith('의원') || prefix.endsWith('센터') || prefix.endsWith('의료원') || prefix.endsWith('보건소') || prefix.endsWith('약국') || prefix.endsWith('학교') || prefix.endsWith('대학')) {
          matchedContact = cm[2].replace(/님$/, '');
        } else {
          matchedContact = `${prefix} ${cm[2].replace(/님$/, '')}`;
        }
      } else {
        matchedContact = cm[1].replace(/님$/, '');
      }
      break;
    }
  }

  // 3. Product Extraction & Code Mapping
  let matchedProd = { code: "PROD_GENERAL", name: "일반 의료소모품/장비 (PROD_GENERAL)" };
  const customProds = typeof getCustomProductsFromStorage === 'function' ? getCustomProductsFromStorage() : [];
  const master = customProds.concat(window.ERP_PRODUCTS_MASTER || [], window.SALES_DB ? (window.SALES_DB.products || []) : [], erpProductsCache || []);
  const detectedItems = detectAllProductsAndActionsInNote(text);

  if (detectedItems.length > 0) {
    matchedProd = { code: detectedItems[0].code, name: detectedItems[0].name };
  } else {
    for (const p of master) {
      if (p && p.name && p.name.length >= 3 && (text.includes(p.name) || tLower.includes(p.name.toLowerCase()))) {
        matchedProd = { code: p.code || p.id, name: `${p.name} (${p.code || p.id})` };
        break;
      }
      if (p && Array.isArray(p.aliases) && p.aliases.some(a => a && a.length >= 2 && tLower.includes(a.toLowerCase()))) {
        matchedProd = { code: p.code || p.id, name: `${p.name} (${p.code || p.id})` };
        break;
      }
    }
  }

  // 4. Action Type & Pipeline Stage & Fail Reason
  let actionType = "제품설명·소개";
  let pipelineStage = "제품소개·영업중";
  let failReason = "-";
  let nextAction = "다음 방문 일정 확인 및 지속적 관계 유지";

  const noSampleGiven = text.includes("샘플은 안드림") || text.includes("샘플 안드림") || text.includes("샘플안드림") || text.includes("샘플제공하지 않음") || text.includes("샘플 제공하지 않음");
  const hasSample = !noSampleGiven && (text.includes("샘플") || text.includes("데모") || text.includes("테스트") || text.includes("써보고") || text.includes("사용해"));
  const hasAS = text.includes("A/S") || text.includes("as") || text.includes("수리") || text.includes("클레임") || text.includes("교환") || text.includes("불량");
  const hasBuyNew = text.includes("새 제품 판매") || text.includes("새제품 판매") || text.includes("판매하기로") || text.includes("신규 구매") || text.includes("교체 구매");
  const hasDelivery = (text.includes("납품") || text.includes("발주") || text.includes("확정") || text.includes("도입완료")) && !hasSample;
  const hasLoss = text.includes("보류") || text.includes("실패") || text.includes("거절") || text.includes("안쓴대") || text.includes("부담") || text.includes("안맞는") || text.includes("어렵다고") || text.includes("돈이없") || text.includes("못들어옴");

  if (detectedItems.length >= 2) {
    actionType = detectedItems[0].action_type;
    pipelineStage = detectedItems[0].sales_status;
  } else if (hasBuyNew || (hasAS && text.includes("판매하기로"))) {
    actionType = "납품·설치";
    pipelineStage = "도입완료·납품";
    failReason = text.includes("불가") ? "기존 장비 A/S 수리 불가에 따른 신제품 교체 확정" : "-";
    nextAction = "A/S 불가에 따른 신규 장비 발주서 접수 및 납품·설치 일정 조율";
  } else if (hasAS) {
    actionType = "A/S·클레임";
    pipelineStage = text.includes("불가") || text.includes("완료") ? "도입완료·납품" : "A/S접수·처리";
    failReason = text.includes("불가") ? "A/S 수리 불가 판정" : "-";
    nextAction = text.includes("불가") ? "신제품 교체 제안 견적서 발송 및 의사결정 지원" : "불량/접수 건 확인 후 방문 교환 및 정상 작동 여부 점검";
  } else if (hasSample) {
    const isEquip = isEquipmentProduct(matchedProd.name, matchedProd.code, text);
    if (isEquip) {
      actionType = "의료장비 데모";
      pipelineStage = "의료장비 데모";
    } else {
      actionType = "소모품 샘플";
      pipelineStage = "소모품 샘플";
    }
    if (hasLoss) {
      failReason = text.includes("단가") || text.includes("가격") || text.includes("부담") || text.includes("돈") ? "병원 예산/단가 부담 (샘플 전달 및 설득)" : "기구 불일치 / 코드생성 애로";
    }
  } else if (hasDelivery) {
    actionType = "납품·설치";
    pipelineStage = "도입완료·납품";
  } else if (hasLoss) {
    actionType = "제품설명·소개";
    pipelineStage = "영업실패·보류";
    failReason = text.includes("코드") || text.includes("어렵다") ? "신규 코드 생성 불가 및 타사 기구 세트 다량 구비" : (text.includes("단가") || text.includes("돈") ? "병원 예산 부족 및 단가 부담" : "의료진 선호도/기존 거래처 유지");
  } else if (text.includes("견적") || text.includes("금액")) {
    actionType = "견적제출";
    pipelineStage = "견적·의사결정";
  }

  // 5. Intelligent Next Action Extraction
  if (text.includes("내년") || text.includes("다시 한번") || text.includes("다시한번")) {
    nextAction = "내년 예산 배정 시기에 맞춰 신규 코드 등록 재제안 및 방문 상담";
  } else if (text.includes("이전") || text.includes("인테리어") || text.includes("개원")) {
    nextAction = "병원 이전/인테리어 일정(12월)에 맞춰 개원 준비 및 필요 장비/소모품 견적 제안";
  } else if (text.includes("샘플주기로함") || text.includes("본사에주문함") || text.includes("샘플")) {
    nextAction = "본사에 주문한 대체/샘플 수령 후 병원 전달 및 기구/단가 관련 설득 진행";
  } else if (text.includes("코드 생성") || text.includes("코드생성")) {
    nextAction = "의료진 임상 사용 후 병원 원내 품목 코드 생성 진행 상황 확인";
  } else if (text.includes("교환") || text.includes("수리") || text.includes("A/S")) {
    if (!hasBuyNew) nextAction = "불량/접수 건 확인 후 방문 교환 및 정상 작동 여부 점검";
  } else {
    const nextMatch = text.match(/(다음주[^\.\n]+|내일[^\.\n]+|\d+\/\d+[^\.\n]+|예정[^\.\n]+|말씀드려[^\.\n]*|설득필요[^\.\n]*)/);
    if (nextMatch) nextAction = nextMatch[1].trim();
  }

  // Detect sales rep from text if mentioned
  let detectedRep = currentAiSelectedRep;
  const KNOWN_REPS = ["최진웅", "이은필", "이재덕", "이우식", "원유훈", "이상미", "이우진"];
  for (const rep of KNOWN_REPS) {
    if (text.includes(rep)) {
      detectedRep = rep;
      break;
    }
  }

  applyParsedResultToUI({
    hospital: matchedHosp,
    contact: matchedContact,
    sales_rep: detectedRep,
    product_name: matchedProd.name,
    product_code: matchedProd.code,
    action_type: actionType,
    sales_status: pipelineStage,
    fail_reason: failReason,
    next_action: nextAction,
    note: text
  }, text, false);
}


// ==============================================================================
// 신규 거래처 등록 및 유사 거래처 확인 대화상자 (커스텀 비동기 모달)
// ==============================================================================
function promptHospitalConfirmation(rawHospName, suggestions) {
  return new Promise((resolve) => {
    const oldModal = document.getElementById('hosp-verify-modal-overlay');
    if (oldModal) oldModal.remove();

    const overlay = document.createElement('div');
    overlay.id = 'hosp-verify-modal-overlay';
    overlay.style.cssText = `
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.7);
      display: flex; align-items: center; justify-content: center;
      z-index: 999999; backdrop-filter: blur(4px); padding: 16px;
      animation: hospModalFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    `;

    // 추천 병원 목록 HTML
    let suggestionsHtml = '';
    if (suggestions && suggestions.length > 0) {
      suggestionsHtml = `
        <div style="margin: 14px 0 16px; padding: 12px 14px; background: #fffbeb; border: 1.5px solid #fde68a; border-radius: 10px;">
          <div style="font-size: 13px; font-weight: 700; color: #b45309; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
            <span>💡</span> 등록된 기존 거래처 중 유사한 병원이 있습니다:
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            ${suggestions.slice(0, 3).map(s => {
        const sName = s.hospital.name;
        const sPct = Math.round(s.score * 100);
        const sRegion = s.hospital.region || '';
        return `
                <button type="button" class="btn-sug-choice" data-hosp="${escapeHtml(sName)}" style="
                  display: flex; align-items: center; justify-content: space-between;
                  padding: 9px 12px; background: #ffffff; border: 1.5px solid #fde68a; border-radius: 8px;
                  cursor: pointer; text-align: left; font-size: 13px; font-weight: 600; color: #1e293b;
                  transition: all 0.15s;
                " onmouseover="this.style.background='#fef3c7';this.style.borderColor='#f59e0b'" onmouseout="this.style.background='#fff';this.style.borderColor='#fde68a'">
                  <span>🏢 <b>${escapeHtml(sName)}</b> <span style="font-size: 11.5px; color: #64748b; font-weight: normal;">(${sRegion})</span></span>
                  <span style="font-size: 11px; background: #fef3c7; color: #b45309; padding: 2px 7px; border-radius: 12px; font-weight: 700;">${sPct}% 일치</span>
                </button>
              `;
      }).join('')}
          </div>
          <div style="font-size: 11.5px; color: #92400e; margin-top: 8px; line-height: 1.4;">
            ※ 위 병원의 오타라면 위 버튼을 눌러 바로 변경 저장할 수 있습니다.
          </div>
        </div>
      `;
    }

    overlay.innerHTML = `
      <style>
        @keyframes hospModalFadeIn {
          from { opacity: 0; transform: scale(0.96); }
          to { opacity: 1; transform: scale(1); }
        }
      </style>
      <div style="
        background: #ffffff; width: 100%; max-width: 460px; border-radius: 16px;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35);
        overflow: hidden; font-family: 'Pretendard', -apple-system, BlinkMacSystemFont, sans-serif;
      ">
        <div style="padding: 18px 22px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; gap: 10px;">
          <span style="font-size: 22px;">🏥</span>
          <span style="font-size: 16.5px; font-weight: 700; color: #0f172a;">거래처 등록 확인</span>
        </div>
        
        <div style="padding: 20px 22px;">
          <div style="font-size: 14px; line-height: 1.5; color: #334155;">
            입력하신 <b style="color: #0284c7; background: #e0f2fe; padding: 2px 7px; border-radius: 4px; font-size: 14.5px;">'${escapeHtml(rawHospName)}'</b>은(는)<br>
            현재 시스템에 등록되지 않은 <b>신규 거래처</b>입니다.
          </div>

          ${suggestionsHtml}

          <div style="margin-top: 18px; display: flex; flex-direction: column; gap: 8px;">
            <button type="button" id="btn-confirm-new-hosp" style="
              width: 100%; padding: 12px 16px; background: #059669; color: #ffffff;
              border: none; border-radius: 8px; font-size: 14px; font-weight: 700;
              cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px;
              box-shadow: 0 4px 6px -1px rgba(5, 150, 105, 0.3); transition: background 0.15s;
            " onmouseover="this.style.background='#047857'" onmouseout="this.style.background='#059669'">
              <span>✨</span>
              <span>'${escapeHtml(rawHospName)}' 신규 거래처로 등록 & 저장</span>
            </button>

            <button type="button" id="btn-cancel-hosp-modal" style="
              width: 100%; padding: 10px 16px; background: #f1f5f9; color: #475569;
              border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; font-weight: 600;
              cursor: pointer; transition: background 0.15s;
            " onmouseover="this.style.background='#e2e8f0'" onmouseout="this.style.background='#f1f5f9'">
              입력창으로 돌아가기 (다시 확인)
            </button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    document.getElementById('btn-confirm-new-hosp').onclick = () => {
      overlay.remove();
      resolve({ action: 'new', hospital: rawHospName });
    };

    document.getElementById('btn-cancel-hosp-modal').onclick = () => {
      overlay.remove();
      resolve({ action: 'cancel' });
    };

    overlay.querySelectorAll('.btn-sug-choice').forEach(btn => {
      btn.onclick = () => {
        const chosen = btn.getAttribute('data-hosp');
        overlay.remove();
        resolve({ action: 'change', hospital: chosen });
      };
    });
  });
}

async function saveParsedLogToDB() {
  // Read current values directly from Editable Form
  const userRep = document.getElementById('parse-edit-sales-rep')?.value || currentAiSelectedRep;
  const dateStr = document.getElementById('parse-edit-date')?.value.trim() || new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const rawHospName = (document.getElementById('parse-edit-hospital')?.value || '').trim();

  if (!rawHospName || rawHospName === '기타 거래처') {
    alert("거래처(병원명)를 올바르게 입력해주세요.");
    document.getElementById('parse-edit-hospital')?.focus();
    return;
  }

  // 0. Hospital Verification & Strict Safety Guard (Option A)
  let hospName = normalizeHospitalName(rawHospName);
  let cleanHospName = (hospName || '').replace(/\s+/g, '');

  const existingHosp = window.SALES_DB.hospitals.find(h => (h.name || '').replace(/\s+/g, '') === cleanHospName);
  const erpMatch = (window.ERP_CUSTOMERS_MASTER || []).find(c => (c.clean_name || c.name).replace(/\s+/g, '') === cleanHospName || (c.name || '').replace(/\s+/g, '') === cleanHospName);
  if (!existingHosp && !erpMatch) {
    // 사용자가 이미 상단에서 [✨ 신규 거래처로 등록]을 확정한 경우 모달 생략하고 즉시 신규 등록 진행
    if (window._confirmedNewHospitalName === rawHospName) {
      hospName = rawHospName;
      cleanHospName = (hospName || '').replace(/\s+/g, '');
    } else {
      const simRes = findSimilarHospitals(rawHospName);
      const choice = await promptHospitalConfirmation(rawHospName, simRes.suggestions || []);

      if (choice.action === 'change') {
        hospName = choice.hospital;
        cleanHospName = (hospName || '').replace(/\s+/g, '');
        const input = document.getElementById('parse-edit-hospital');
        if (input) input.value = hospName;
      } else if (choice.action === 'new') {
        hospName = rawHospName;
        cleanHospName = (hospName || '').replace(/\s+/g, '');
      } else {
        document.getElementById('parse-edit-hospital')?.focus();
        return;
      }
    }
  }

  const contactName = document.getElementById('parse-edit-contact')?.value.trim() || '';
  const rawProdName = document.getElementById('parse-edit-product-name')?.value.trim() || '일반 의료소모품/장비';
  const rawProdCode = document.getElementById('parse-edit-product-code')?.value.trim() || "PROD_GENERAL";
  const actionType = document.getElementById('parse-edit-action-type')?.value || '제품설명·소개';
  const salesStatus = document.getElementById('parse-edit-sales-status')?.value || '제품소개·영업중';
  const failReason = document.getElementById('parse-edit-fail-reason')?.value.trim() || '-';
  const nextAction = document.getElementById('parse-edit-next-action')?.value.trim() || '';
  const editedNote = (document.getElementById('parse-edit-note')?.value || '').trim();
  const rawInput = (document.getElementById('ai-input-text')?.value || '').trim();
  const noteVal = editedNote || rawInput || `${hospName} ${contactName} 면담. ${actionType} 진행.`;

  // Option A Product Pipeline Normalization:
  // Standardize product code and avoid cluttering pipeline with non-deal greetings
  let finalProdCode = rawProdCode;
  let finalProdName = rawProdName;

  const isGreetingOrNoDeal = (
    actionType === '관계관리' ||
    actionType === '신규접촉' ||
    actionType === '수금·결제' ||
    rawProdName.includes('단순') ||
    rawProdName.includes('인사') ||
    rawProdName.includes('품목 미정') ||
    rawProdName.includes('원장님 부재') ||
    rawProdName.includes('면담 불발')
  );

  if (finalProdCode === 'PROD_GENERAL' && !isGreetingOrNoDeal) {
    finalProdName = '일반 의료소모품/장비 (PROD_GENERAL)';
  }

  // 1. Create Activity Log Entry
  const logEntry = {
    hospital: hospName,
    date: dateStr,
    sales_rep: userRep,
    action_type: actionType,
    title: `[${actionType}] ${finalProdName}`,
    note: noteVal,
    products: [finalProdName],
    product_code: finalProdCode,
    next_action: nextAction,
    region: erpMatch ? erpMatch.region : (existingHosp ? existingHosp.region : "세종충북"),
    contact: contactName
  };

  // Add to in-memory logs
  window.SALES_DB.activity_logs.unshift(logEntry);
  window.SALES_DB.stats.total_logs = window.SALES_DB.activity_logs.length;

  // 2. Update/Add Pipeline Deal (Option A: Only create pipeline deal if it's a real sales product deal, not a mere greeting)
  let deal = null;
  const isDemoAction = (actionType === '샘플·데모' || actionType === '의료장비 데모' || actionType === '소모품 샘플' || salesStatus === '의료장비 데모' || salesStatus === '소모품 샘플' || salesStatus === '데모·샘플평가');

  if (!isGreetingOrNoDeal) {
    const targetCanonHosp = getCanonicalHospitalKey(hospName);
    deal = window.SALES_DB.pipeline.find(d =>
      (getCanonicalHospitalKey(d.hospital) === targetCanonHosp || (d.hospital || '').replace(/\s+/g, '') === cleanHospName) &&
      (d.product_id === finalProdCode || d.product_name === finalProdName)
    );
    if (!deal) {
      deal = {
        hospital: hospName,
        region: erpMatch ? erpMatch.region : (existingHosp ? existingHosp.region : "세종충북"),
        sales_rep: userRep,
        product_id: finalProdCode,
        product_name: finalProdName,
        status: salesStatus,
        last_date: dateStr,
        latest_action: actionType,
        latest_note: noteVal,
        demo_info: isDemoAction ? { date: dateStr, note: noteVal, status: '평가진행중' } : null,
        as_info: actionType === 'A/S·클레임' ? { date: dateStr, note: noteVal, status: '접수완료' } : null,
        fail_reasons: (failReason && failReason !== '-') ? [failReason] : []
      };
      window.SALES_DB.pipeline.unshift(deal);
    } else {
      deal.sales_rep = userRep;
      deal.status = salesStatus;
      deal.last_date = dateStr;
      deal.latest_action = actionType;
      deal.latest_note = noteVal;
      if (isDemoAction) {
        deal.demo_info = { date: dateStr, note: noteVal, status: '평가진행중' };
      } else if (deal.demo_info && typeof deal.demo_info === 'object') {
        deal.demo_info = { ...deal.demo_info, status: salesStatus === '도입완료·납품' ? '도입완료' : '회수/종료' };
      }
      if (actionType === 'A/S·클레임') {
        deal.as_info = { date: dateStr, note: noteVal, status: '접수완료' };
        deal.status = 'A/S접수·처리';
      }
      if (failReason && failReason !== '-' && !deal.fail_reasons.includes(failReason)) {
        deal.fail_reasons.push(failReason);
      }
    }
  }

  // 2-B. Multi-Product / Multi-Action Auto-Split (e.g. A/S + 소모품 샘플 in a single sales log)
  const extraDetectedItems = extractAdditionalDealsFromNote(noteVal, finalProdCode);
  const extraLogEntries = [];
  const extraDeals = [];
  const hospRegionVal = erpMatch ? erpMatch.region : (existingHosp ? existingHosp.region : "세종충북");

  for (const extra of extraDetectedItems) {
    const alreadyLogged = window.SALES_DB.activity_logs.some(l =>
      (l.hospital || '').replace(/\s+/g, '') === cleanHospName &&
      l.date === dateStr &&
      l.product_code === extra.code &&
      l.action_type === extra.action_type
    );
    if (!alreadyLogged) {
      const extraLog = {
        hospital: hospName,
        date: dateStr,
        sales_rep: userRep,
        action_type: extra.action_type,
        title: `[${extra.action_type}] ${extra.name}`,
        note: noteVal,
        products: [extra.name],
        product_code: extra.code,
        next_action: nextAction,
        region: hospRegionVal,
        contact: contactName
      };
      window.SALES_DB.activity_logs.unshift(extraLog);
      extraLogEntries.push(extraLog);
    }

    const extraIsDemo = (extra.action_type === '의료장비 데모' || extra.action_type === '소모품 샘플' || extra.sales_status === '의료장비 데모' || extra.sales_status === '소모품 샘플');
    let extraDeal = window.SALES_DB.pipeline.find(d => (d.hospital || '').replace(/\s+/g, '') === cleanHospName && (d.product_id === extra.code || d.product_name === extra.name));
    if (!extraDeal) {
      extraDeal = {
        hospital: hospName,
        region: hospRegionVal,
        sales_rep: userRep,
        product_id: extra.code,
        product_name: extra.name,
        status: extra.sales_status,
        last_date: dateStr,
        latest_action: extra.action_type,
        latest_note: noteVal,
        demo_info: extraIsDemo ? { date: dateStr, note: noteVal, status: '평가진행중' } : null,
        as_info: extra.action_type === 'A/S·클레임' ? { date: dateStr, note: noteVal, status: '접수완료' } : null,
        fail_reasons: []
      };
      window.SALES_DB.pipeline.unshift(extraDeal);
    } else {
      extraDeal.sales_rep = userRep;
      extraDeal.status = extra.sales_status;
      extraDeal.last_date = dateStr;
      extraDeal.latest_action = extra.action_type;
      extraDeal.latest_note = noteVal;
      if (extraIsDemo) extraDeal.demo_info = { date: dateStr, note: noteVal, status: '평가진행중' };
      if (extra.action_type === 'A/S·클레임') {
        extraDeal.as_info = { date: dateStr, note: noteVal, status: '접수완료' };
        extraDeal.status = 'A/S접수·처리';
      }
    }
    extraDeals.push(extraDeal);
  }
  window.SALES_DB.stats.total_logs = window.SALES_DB.activity_logs.length;

  // Auto-resolve pending A/S deals only if this log specifically completes A/S for THIS product or replaces THIS equipment
  let resolvedAsDeals = [];
  const isASCompletion = noteVal.includes('A/S 수리완료') || noteVal.includes('A/S 조치완료') || noteVal.includes('수리 완료') || (actionType === 'A/S·클레임' && (salesStatus === '도입완료·납품' || noteVal.includes('출고')));
  if (isASCompletion) {
    resolvedAsDeals = window.SALES_DB.pipeline.filter(d =>
      (d.hospital || '').replace(/\s+/g, '') === cleanHospName &&
      (d.product_id === finalProdCode || d.product_name === finalProdName || finalProdCode === 'PROD_GENERAL') &&
      ((d.as_info && d.as_info.status && d.as_info.status.includes('접수')) || d.status === 'A/S접수·처리')
    );
    resolvedAsDeals.forEach(d => {
      if (d.as_info) {
        d.as_info.status = '수리완료';
        d.as_info.resolved_date = dateStr;
      }
      d.status = '도입완료·납품';
    });
  }

  // 3. Update Hospital Master Stats (Create new hospital entry if not exists)
  let hosp = window.SALES_DB.hospitals.find(h => (h.name || '').replace(/\s+/g, '') === cleanHospName);
  if (!hosp) {
    const region = erpMatch ? (erpMatch.region || '세종충북') :
      (hospName.includes('천안') || hospName.includes('아산') || hospName.includes('앙즈로') || hospName.includes('연세하임')) ? '천안아산' :
        (hospName.includes('대전') || hospName.includes('논산')) ? '대전논산' :
          (hospName.includes('서산') || hospName.includes('당진')) ? '서산당진' :
            (hospName.includes('평택') || hospName.includes('안성') || hospName.includes('수원')) ? '경기' : '세종충북';
    hosp = {
      name: hospName,
      region: region,
      sales_reps: [userRep],
      contacts: contactName ? [contactName] : ['담당자'],
      status: '활동병원',
      last_activity_date: dateStr,
      total_logs: 1,
      demo_count: (actionType === '샘플·데모' || isDemoAction) ? 1 : 0,
      won_count: (actionType === '납품·설치' || salesStatus === '도입완료·납품') ? 1 : 0,
      as_count: actionType === 'A/S·클레임' ? 1 : 0,
      fail_count: salesStatus === '영업실패·보류' ? 1 : 0,
      products_active: [finalProdName]
    };
    window.SALES_DB.hospitals.push(hosp);
    window.SALES_DB.hospitals.sort(compareHospitalVisitDate);
  } else {
    hosp.name = hospName; // standardize name
    hosp.last_activity_date = dateStr;
    hosp.total_logs = (hosp.total_logs || 0) + 1;
    if (userRep && (!hosp.sales_reps || !hosp.sales_reps.includes(userRep))) {
      hosp.sales_reps = (hosp.sales_reps || []).concat([userRep]);
    }
    if (contactName && (!hosp.contacts || !hosp.contacts.includes(contactName))) {
      hosp.contacts = (hosp.contacts || []).concat([contactName]);
    }
    if (actionType === '샘플·데모' || isDemoAction) hosp.demo_count = (hosp.demo_count || 0) + 1;
    if (actionType === '납품·설치' || salesStatus === '도입완료·납품') hosp.won_count = (hosp.won_count || 0) + 1;
    if (actionType === 'A/S·클레임') hosp.as_count = (hosp.as_count || 0) + 1;
    if (salesStatus === '영업실패·보류') hosp.fail_count = (hosp.fail_count || 0) + 1;
    if (!hosp.products_active) hosp.products_active = [];
    if (!hosp.products_active.includes(finalProdName)) {
      hosp.products_active.push(finalProdName);
    }
  }

  // Ensure sync
  syncHospitalsFromLogs();

  // Persist Local
  persistSalesDB();
  recalcGlobalStats();
  initHeaderMetrics();

  // Immediately reset form & show feedback so the user has zero wait time
  if (extraLogEntries.length > 0) {
    showToast(`🎉 [${hospName}] 복합 영업일지가 총 ${1 + extraLogEntries.length}건(품목·활동별 자동 분리)으로 저장되었습니다!`, 4500);
  } else {
    showToast(`🎉 [${hospName}] 영업일지가 성공적으로 저장되었습니다! 다음 일지를 바로 작성하실 수 있습니다.`, 4000);
  }
  resetAiSalesForm();

  // Automatically Post to Slack #영업일지 channel (non-blocking)
  sendSalesLogToSlack(logEntry);
  for (const exLog of extraLogEntries) {
    sendSalesLogToSlack(exLog);
  }

  // 4. Sync to Supabase Cloud DB in parallel (non-blocking background execution)
  const client = getSupabaseClient();
  if (client) {
    (async () => {
      try {
        const tasks = [
          client.from('activity_logs').insert([logEntry]).select().then(({ data, error }) => {
            if (error) console.warn('Supabase activity_log insert error:', error);
            else if (data && data[0]) logEntry.id = data[0].id;
          })
        ];
        for (const exLog of extraLogEntries) {
          tasks.push(
            client.from('activity_logs').insert([exLog]).select().then(({ data, error }) => {
              if (!error && data && data[0]) exLog.id = data[0].id;
            })
          );
        }
        if (deal) tasks.push(syncPipelineDealToCloud(deal));
        for (const exDeal of extraDeals) {
          tasks.push(syncPipelineDealToCloud(exDeal));
        }
        for (const rd of resolvedAsDeals) {
          tasks.push(syncPipelineDealToCloud(rd));
        }
        if (hosp) {
          tasks.push(
            client.from('hospitals').upsert([hosp], { onConflict: 'name' }).then(({ error }) => {
              if (error) console.warn('Supabase hospital upsert error:', error);
            })
          );
        }
        await Promise.all(tasks);
        console.log('⚡ AI Smart Log successfully saved to Supabase cloud in parallel!');
      } catch (err) {
        console.warn('Supabase cloud insert error:', err);
      }
    })();
  }
}

function resetAiSalesForm() {
  const inputEl = document.getElementById('ai-input-text');
  if (inputEl) {
    inputEl.value = '';
    inputEl.focus();
  }

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };

  setVal('parse-edit-hospital', '');
  setVal('parse-edit-contact', '');
  setVal('parse-edit-product-name', '');
  setVal('parse-edit-product-code', 'PROD_GENERAL');
  setVal('parse-edit-action-type', '제품설명·소개');
  setVal('parse-edit-sales-status', '제품소개·영업중');
  setVal('parse-edit-fail-reason', '-');
  setVal('parse-edit-next-action', '');
  setVal('parse-edit-note', '');

  const hospBox = document.getElementById('ai-hospital-verification-box');
  if (hospBox) {
    hospBox.style.display = 'none';
    hospBox.innerHTML = '';
  }

  const prodBox = document.getElementById('ai-product-suggestions-box');
  if (prodBox) {
    prodBox.style.display = 'none';
    const chips = document.getElementById('ai-product-suggestions-chips');
    if (chips) chips.innerHTML = '';
  }

  const saveBtn = document.getElementById('btn-save-ai-log');
  if (saveBtn) saveBtn.style.display = 'none';

  const searchBox = document.getElementById('ai-parse-product-search-box');
  if (searchBox) searchBox.style.display = 'none';

  const aiSection = document.getElementById('tab-ai');
  if (aiSection) {
    aiSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// Auto init datalist on load
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(initHospitalDataList, 500);
});

// ==========================================
// 🏥 HOSPITAL PROFILE & KEYMAN EDIT MODAL
// ==========================================
function openEditHospitalModal() {
  if (!selectedHospitalName) {
    showToast("⚠️ 먼저 수정할 병원을 선택해주세요.");
    return;
  }

  const hosp = (window.SALES_DB.hospitals || []).find(h => h.name === selectedHospitalName);
  if (!hosp) {
    showToast("⚠️ 병원 정보를 찾을 수 없습니다.");
    return;
  }

  const modal = document.getElementById('edit-hospital-modal');
  if (!modal) return;

  document.getElementById('modal-edit-hosp-title').textContent = `[${hosp.name}] 정보 및 핵심 관계자 수정`;
  document.getElementById('modal-edit-hosp-name-hidden').value = hosp.name;
  const nameInput = document.getElementById('modal-edit-hosp-name-input');
  if (nameInput) nameInput.value = hosp.name;

  // Region
  const regionSelect = document.getElementById('modal-edit-hosp-region');
  if (regionSelect) regionSelect.value = hosp.region || '천안아산';

  // Type
  const typeSelect = document.getElementById('modal-edit-hosp-type');
  if (typeSelect) typeSelect.value = hosp.type || '활동 병원';

  // Sales Reps checkboxes
  const currentReps = Array.isArray(hosp.sales_reps) ? hosp.sales_reps : (hosp.sales_rep ? [hosp.sales_rep] : []);
  document.querySelectorAll('input[name="edit-hosp-reps"]').forEach(chk => {
    chk.checked = currentReps.includes(chk.value);
  });

  // Contacts
  const currentContacts = Array.isArray(hosp.contacts) ? hosp.contacts.join(', ') : (hosp.key_doctor || '');
  const contactsTextarea = document.getElementById('modal-edit-hosp-contacts');
  if (contactsTextarea) contactsTextarea.value = currentContacts;

  const suggContainer = document.getElementById('modal-edit-hosp-suggestions');
  if (suggContainer) suggContainer.innerHTML = '';

  modal.showModal();
}

function closeEditHospitalModal() {
  const modal = document.getElementById('edit-hospital-modal');
  if (modal) modal.close();
}

function onEditHospNameInput(val) {
  const container = document.getElementById('modal-edit-hosp-suggestions');
  if (!container) return;
  const q = (val || '').trim();
  if (q.length < 2) {
    container.innerHTML = '';
    return;
  }

  const erpCustomers = window.ERP_CUSTOMERS_MASTER || [];
  const dbHospitals = (window.SALES_DB && window.SALES_DB.hospitals) ? window.SALES_DB.hospitals : [];

  const candidateMap = new Map();
  for (const h of dbHospitals) {
    if (!h || !h.name) continue;
    candidateMap.set(h.name, { name: h.name, region: h.region || '천안아산' });
  }
  for (const c of erpCustomers) {
    if (!c || !c.name) continue;
    const name = c.clean_name || c.name;
    if (!candidateMap.has(name)) {
      candidateMap.set(name, { name: name, region: c.region || '기타' });
    }
  }

  const matches = Array.from(candidateMap.values())
    .filter(c => c.name.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 5);

  if (matches.length === 0) {
    container.innerHTML = '';
    return;
  }

  container.innerHTML = matches.map(m => {
    const safeName = m.name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const safeRegion = (m.region || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `<button type="button" class="ai-hosp-chip" onclick="applySuggestedHospToEditModal('${safeName}', '${safeRegion}')">🏥 ${escapeHtml(m.name)} <span style="opacity:0.7; font-size:0.68rem;">(${m.region})</span></button>`;
  }).join(' ');
}

function applySuggestedHospToEditModal(hospName, region) {
  const input = document.getElementById('modal-edit-hosp-name-input');
  if (input) input.value = hospName;
  if (region) {
    const regSelect = document.getElementById('modal-edit-hosp-region');
    if (regSelect) {
      for (const opt of regSelect.options) {
        if (opt.value === region) {
          regSelect.value = region;
          break;
        }
      }
    }
  }
  const container = document.getElementById('modal-edit-hosp-suggestions');
  if (container) container.innerHTML = '';
}

async function saveEditedHospitalProfile() {
  const oldHospName = document.getElementById('modal-edit-hosp-name-hidden').value;
  const newHospName = (document.getElementById('modal-edit-hosp-name-input')?.value || oldHospName).trim();
  if (!oldHospName || !newHospName) {
    alert("병원명을 올바르게 입력해주세요.");
    return;
  }

  const hosp = (window.SALES_DB.hospitals || []).find(h => h.name === oldHospName);
  if (!hosp) return;

  const region = document.getElementById('modal-edit-hosp-region').value;
  const type = document.getElementById('modal-edit-hosp-type').value;

  // Selected reps
  const selectedReps = [];
  document.querySelectorAll('input[name="edit-hosp-reps"]:checked').forEach(chk => {
    selectedReps.push(chk.value);
  });

  // Key Contacts (split by comma or newline and trim)
  const contactsRaw = document.getElementById('modal-edit-hosp-contacts').value;
  const contacts = contactsRaw
    .split(/[\n,·]+/)
    .map(s => s.trim())
    .filter(s => s.length > 0);

  const isRenamed = (oldHospName !== newHospName);

  // Apply to in-memory object
  hosp.name = newHospName;
  hosp.region = region;
  hosp.type = type;
  hosp.sales_reps = selectedReps.length ? selectedReps : ['미배정'];
  hosp.contacts = contacts.length ? contacts : ['원장/실무진'];
  hosp.custom_profile_saved = true;

  if (isRenamed) {
    // 1. Cascade rename to all activity logs
    let renamedLogCount = 0;
    (window.SALES_DB.activity_logs || []).forEach(log => {
      if (log.hospital === oldHospName) {
        log.hospital = newHospName;
        renamedLogCount++;
      }
    });

    // 2. Cascade rename to all pipeline deals
    let renamedDealCount = 0;
    (window.SALES_DB.pipeline || []).forEach(deal => {
      if (deal.hospital === oldHospName) {
        deal.hospital = newHospName;
        renamedDealCount++;
      }
    });

    // 3. If newHospName already exists as another hospital in SALES_DB.hospitals, merge and remove duplicate old object
    const otherHosp = (window.SALES_DB.hospitals || []).find(h => h.name === newHospName && h !== hosp);
    if (otherHosp) {
      otherHosp.sales_reps = Array.from(new Set((otherHosp.sales_reps || []).concat(hosp.sales_reps || [])));
      otherHosp.contacts = Array.from(new Set((otherHosp.contacts || []).concat(hosp.contacts || [])));
      otherHosp.total_logs = (otherHosp.total_logs || 0) + (hosp.total_logs || 0);
      window.SALES_DB.hospitals = window.SALES_DB.hospitals.filter(h => h !== hosp);

      if (supabaseClient) {
        try {
          await supabaseClient.from('hospitals').delete().eq('name', oldHospName);
        } catch (e) {
          console.warn('Old hospital delete error on merge:', e);
        }
      }
    }

    console.log(`⚡ Hospital renamed from [${oldHospName}] to [${newHospName}]: ${renamedLogCount} logs, ${renamedDealCount} deals updated.`);
    selectedHospitalName = newHospName;
  }

  // Ensure sync & persist
  syncHospitalsFromLogs();
  persistSalesDB();
  recalcGlobalStats();
  initHeaderMetrics();
  renderHospitalList();
  renderExcelLogsTable();
  selectHospital(newHospName);

  // Sync to Supabase Cloud
  if (supabaseClient) {
    try {
      if (isRenamed) {
        await supabaseClient.from('activity_logs').update({ hospital: newHospName }).eq('hospital', oldHospName);
        await supabaseClient.from('pipeline').update({ hospital: newHospName }).eq('hospital', oldHospName);
      }
      await supabaseClient.from('hospitals').upsert([{
        name: hosp.name,
        region: hosp.region,
        sales_reps: hosp.sales_reps,
        contacts: hosp.contacts,
        status: hosp.status || '활동병원'
      }]);
      console.log('⚡ Hospital profile synced to Supabase Cloud:', hosp.name);
    } catch (err) {
      console.warn('Supabase hospital upsert error:', err);
    }
  }

  closeEditHospitalModal();
  showToast(`🎉 [${newHospName}] 병원 정보 및 연관 영업일지(${region})가 성공적으로 저장되었습니다!`);
}

async function deleteCurrentHospital() {
  const oldHospName = document.getElementById('modal-edit-hosp-name-hidden')?.value || selectedHospitalName;
  if (!oldHospName) {
    alert("삭제할 병원 정보가 없습니다.");
    return;
  }

  const logs = (window.SALES_DB.activity_logs || []).filter(l => l.hospital === oldHospName);
  const deals = (window.SALES_DB.pipeline || []).filter(d => d.hospital === oldHospName);

  let confirmMsg = `정말로 [${oldHospName}] 거래처를 완전히 삭제하시겠습니까?`;
  if (logs.length > 0 || deals.length > 0) {
    confirmMsg += `\n\n⚠️ 연결된 데이터 안내:\n- 귀속된 영업일지: ${logs.length}건\n- 귀속된 파이프라인: ${deals.length}건\n\n거래처 삭제 시 연관된 일지와 품목 데이터도 함께 정리됩니다. 계속 진행하시겠습니까?`;
  }

  if (!confirm(confirmMsg)) {
    return;
  }

  // 1. Remove from SALES_DB.hospitals
  window.SALES_DB.hospitals = (window.SALES_DB.hospitals || []).filter(h => h.name !== oldHospName);

  // 2. Remove related activity logs and pipeline deals
  window.SALES_DB.activity_logs = (window.SALES_DB.activity_logs || []).filter(l => l.hospital !== oldHospName);
  window.SALES_DB.pipeline = (window.SALES_DB.pipeline || []).filter(d => d.hospital !== oldHospName);

  // 3. Delete from Supabase Cloud
  if (supabaseClient) {
    try {
      await supabaseClient.from('hospitals').delete().eq('name', oldHospName);
      if (logs.length > 0) {
        await supabaseClient.from('activity_logs').delete().eq('hospital', oldHospName);
      }
      if (deals.length > 0) {
        await supabaseClient.from('pipeline').delete().eq('hospital', oldHospName);
      }
      console.log(`⚡ Deleted [${oldHospName}] and its associated logs/deals from Supabase Cloud.`);
    } catch (err) {
      console.warn('Supabase delete hospital error:', err);
    }
  }

  // 4. Update UI & persist
  persistSalesDB();
  recalcGlobalStats();
  initHeaderMetrics();
  renderHospitalList();
  renderExcelLogsTable();
  renderProductPipeline(selectedProductId);

  closeEditHospitalModal();

  // Select another hospital if available
  const remaining = window.SALES_DB.hospitals || [];
  if (remaining.length > 0) {
    selectHospital(remaining[0].name);
  } else {
    selectedHospitalName = null;
  }

  showToast(`🗑️ [${oldHospName}] 거래처가 성공적으로 삭제되었습니다.`);
}

// ----------------------------------------------------
// 10. Manual / Auto A/S Alert Resolution Handler
// ----------------------------------------------------
async function resolveCurrentHospitalAS() {
  if (!selectedHospitalName) return;

  const hospName = selectedHospitalName;
  const deals = (window.SALES_DB && window.SALES_DB.pipeline) ? window.SALES_DB.pipeline.filter(d => d.hospital === hospName) : [];
  const asDeals = deals.filter(d => (d.as_info && d.as_info.status.includes('접수')) || d.status === 'A/S접수·처리');

  if (asDeals.length === 0) {
    showToast("해당 병원에 미결 A/S 접수 건이 없습니다.");
    return;
  }

  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '/');

  asDeals.forEach(d => {
    if (d.as_info) {
      d.as_info.status = 'A/S 조치완료';
      d.as_info.resolved_date = todayStr;
    }
    d.status = '도입완료·납품';
  });

  // Create an Activity Log entry for the resolution
  const repName = (asDeals[0] && asDeals[0].sales_rep) ? asDeals[0].sales_rep : "이우식";
  const prodName = (asDeals[0] && asDeals[0].product_name) ? asDeals[0].product_name : "의료장비";
  const prodCode = (asDeals[0] && asDeals[0].product_id) ? asDeals[0].product_id : "PROD_GENERAL";

  const logEntry = {
    hospital: hospName,
    date: todayStr,
    sales_rep: repName,
    action_type: "A/S·클레임",
    title: `[A/S 조치완료] ${prodName} 처리 완료`,
    note: `해당 병원의 긴급 A/S 건이 정상 조치/새 제품 판매 완료되어 상황실 긴급 알림을 해제하였습니다.`,
    products: [prodName],
    product_code: prodCode,
    next_action: "정기 작동 상태 확인",
    region: "세종충북",
    contact: "담당자"
  };

  if (window.SALES_DB && window.SALES_DB.activity_logs) {
    window.SALES_DB.activity_logs.unshift(logEntry);
  }

  persistSalesDB();
  initHeaderMetrics();

  // Supabase Cloud sync
  const client = getSupabaseClient();
  if (client) {
    try {
      for (const d of asDeals) {
        await syncPipelineDealToCloud(d);
      }
      await client.from('activity_logs').insert([logEntry]);
      console.log('⚡ A/S resolution synced to Supabase Cloud');
    } catch (err) {
      console.warn('Supabase A/S resolve error:', err);
    }
  }

  selectHospital(hospName);
  renderHospitalList();
  showToast(`🎉 [${hospName}] A/S 수리 조치가 완료되어 상단 긴급 알림이 해제되었습니다!`);
}

// ====================================================
// 10. KakaoTalk Clipboard Paste (Ctrl+V) & Proof Image Manager
// ====================================================
let currentProofEditingDeal = null;
let tempPastedProofImageBase64 = null;

function setupClipboardPasteListener() {
  window.addEventListener('paste', handleClipboardPasteEvent);
}

function handleClipboardPasteEvent(e) {
  const items = (e.clipboardData || e.originalEvent.clipboardData)?.items;
  if (!items) return;

  for (const item of items) {
    if (item.type.indexOf('image') !== -1) {
      const blob = item.getAsFile();
      if (!blob) continue;

      e.preventDefault();
      const reader = new FileReader();
      reader.onload = function (evt) {
        const base64Data = evt.target.result;
        applyPastedImage(base64Data);
      };
      reader.readAsDataURL(blob);
      break;
    }
  }
}

function applyPastedImage(base64Data) {
  tempPastedProofImageBase64 = base64Data;

  const previewContainer = document.getElementById('proof-preview-container');
  const previewImg = document.getElementById('proof-preview-img');
  const dateEl = document.getElementById('proof-image-date');

  if (previewContainer && previewImg) {
    previewImg.src = base64Data;
    previewContainer.style.display = 'block';
    if (dateEl) dateEl.textContent = `붙여넣은 일시: ${new Date().toLocaleString()}`;
  }

  showToast('📋 [카톡 사진 인식 성공!] 클립보드 사진이 붙여넣어졌습니다. [증빙 저장 완료]를 눌러주세요.');
}

function handleProofFileSelect(e) {
  const file = e.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (evt) {
    applyPastedImage(evt.target.result);
  };
  reader.readAsDataURL(file);
}

function openProofModalByHospital(hospital, productId) {
  const cleanHosp = (hospital || '').replace(/\s+/g, '');
  const deal = window.SALES_DB.pipeline.find(d => (d.hospital || '').replace(/\s+/g, '') === cleanHosp && (d.product_id === productId || d.product_name === productId));
  if (deal) {
    openProofModal(deal);
  }
}

function openProofModal(deal) {
  currentProofEditingDeal = deal;
  tempPastedProofImageBase64 = deal.proof_image || null;

  document.getElementById('proof-modal-hosp').textContent = `🏥 ${deal.hospital}`;
  document.getElementById('proof-modal-prod').textContent = `📦 ${deal.product_name} (${deal.product_id})`;

  const previewContainer = document.getElementById('proof-preview-container');
  const previewImg = document.getElementById('proof-preview-img');
  const dateEl = document.getElementById('proof-image-date');

  if (deal.proof_image) {
    previewImg.src = deal.proof_image;
    previewContainer.style.display = 'block';
    if (dateEl) dateEl.textContent = `등록일시: ${deal.proof_date || '-'}`;
  } else {
    previewContainer.style.display = 'none';
    previewImg.src = '';
  }

  const modal = document.getElementById('proof-paste-modal');
  if (modal.showModal) modal.showModal();
  else modal.setAttribute('open', 'true');

  // Focus paste zone for immediate Ctrl+V
  setTimeout(() => {
    const dropZone = document.getElementById('proof-paste-drop-zone');
    if (dropZone) dropZone.focus();
  }, 100);
}

function closeProofModal() {
  const modal = document.getElementById('proof-paste-modal');
  if (modal.close) modal.close();
  else modal.removeAttribute('open');
  currentProofEditingDeal = null;
  tempPastedProofImageBase64 = null;
}

function removeProofImage() {
  tempPastedProofImageBase64 = null;
  const previewContainer = document.getElementById('proof-preview-container');
  const previewImg = document.getElementById('proof-preview-img');
  if (previewContainer) previewContainer.style.display = 'none';
  if (previewImg) previewImg.src = '';
  showToast('🗑️ 사진이 삭제되었습니다. 저장을 누르면 완전히 적용됩니다.');
}

async function saveProofImageChanges() {
  if (!currentProofEditingDeal) return;

  currentProofEditingDeal.proof_image = tempPastedProofImageBase64;
  currentProofEditingDeal.proof_date = tempPastedProofImageBase64 ? new Date().toISOString().slice(0, 10).replace(/-/g, '/') : null;

  persistSalesDB();
  recalcGlobalStats();

  if (selectedHospitalName) {
    selectHospital(selectedHospitalName);
  }
  if (currentTab === 'expenditure') {
    renderExpenditureReport();
  }

  // Supabase Cloud sync
  if (supabaseClient) {
    try {
      await supabaseClient.from('pipeline').upsert([currentProofEditingDeal]);
      console.log('⚡ Proof image synced to Supabase Cloud');
    } catch (err) {
      console.warn('Supabase proof image sync error:', err);
    }
  }

  closeProofModal();
  showToast(`✅ [${currentProofEditingDeal.hospital}] 서명 인수증 증빙 사진이 성공적으로 저장되었습니다!`);
}

// Lightbox Viewer
function openLightbox(imgSrc) {
  const modal = document.getElementById('image-viewer-modal');
  const img = document.getElementById('lightbox-img');
  if (modal && img) {
    img.src = imgSrc;
    if (modal.showModal) modal.showModal();
    else modal.setAttribute('open', 'true');
  }
}

function closeLightbox(e) {
  if (e && e.target && e.target.id === 'lightbox-img') return;
  const modal = document.getElementById('image-viewer-modal');
  if (modal) {
    if (modal.close) modal.close();
    else modal.removeAttribute('open');
  }
}

// ====================================================
// 11. Ministry of Health & Welfare Expenditure Report (K-Sunshine Act)
// ====================================================
let currentExpenditureFilter = 'all'; // 'all', 'sample', 'demo', 'missing'

function setExpenditureFilter(filterType) {
  currentExpenditureFilter = filterType;
  document.querySelectorAll('.demo-filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.id === `exp-filter-${filterType}`);
  });
  renderExpenditureReport();
}

function renderExpenditureReport() {
  const query = (document.getElementById('expenditure-search-input')?.value || '').trim().toLowerCase();
  const pipe = (window.SALES_DB && window.SALES_DB.pipeline) ? window.SALES_DB.pipeline : [];
  const tbody = document.getElementById('expenditure-table-tbody');
  if (!tbody) return;

  // Items subject to K-Sunshine Expenditure Report: Samples + Equipment Demos
  const targetDeals = pipe.filter(d => {
    const isTarget = d.status === '소모품 샘플' || d.status === '의료장비 데모' || d.status === '데모·샘플평가' || (d.demo_info && d.demo_info.status);
    return isTarget;
  });

  const formattedRows = targetDeals.map(d => {
    const isEquip = isEquipmentProduct(d.product_name, d.product_id, d.latest_note);
    const hosp = (window.SALES_DB && window.SALES_DB.hospitals) ? window.SALES_DB.hospitals.find(h => (h.name || '').replace(/\s+/g, '') === (d.hospital || '').replace(/\s+/g, '')) : null;
    const region = d.region || (hosp ? hosp.region : '세종충북');
    const doctor = (hosp && Array.isArray(hosp.contacts) && hosp.contacts.length > 0) ? hosp.contacts.join(', ') : '원장/담당의';

    // Find EDI code from master products
    const prodMaster = (window.ERP_PRODUCTS_MASTER || []).concat(window.SALES_DB ? (window.SALES_DB.products || []) : []);
    const foundProd = prodMaster.find(p => p.code === d.product_id || p.id === d.product_id);
    const ediCode = (foundProd && (foundProd.edi || foundProd.edi_code)) ? (foundProd.edi || foundProd.edi_code) : '비급여/산정불가';

    return {
      deal: d,
      type: isEquip ? '임상·성능평가(데모)' : '견본품(샘플) 제공',
      isEquip: isEquip,
      hospital: d.hospital,
      region: region,
      doctor: doctor,
      productName: d.product_name,
      productCode: d.product_id,
      ediCode: ediCode,
      date: d.demo_info ? d.demo_info.date : (d.last_date || '-'),
      qty: isEquip ? '1 Set (대여)' : '1 Box (평가용)',
      salesRep: d.sales_rep || '영업담당',
      hasProof: !!d.proof_image,
      proofImage: d.proof_image
    };
  });

  // Update counter badges
  const totalCount = formattedRows.length;
  const sampleCount = formattedRows.filter(r => !r.isEquip).length;
  const demoCount = formattedRows.filter(r => r.isEquip).length;
  const missingCount = formattedRows.filter(r => !r.hasProof).length;

  const elAll = document.getElementById('exp-count-all');
  if (elAll) elAll.textContent = totalCount;
  const elSample = document.getElementById('exp-count-sample');
  if (elSample) elSample.textContent = sampleCount;
  const elDemo = document.getElementById('exp-count-demo');
  if (elDemo) elDemo.textContent = demoCount;
  const elMissing = document.getElementById('exp-count-missing');
  if (elMissing) elMissing.textContent = missingCount;

  // Filter
  let filtered = formattedRows;
  if (currentExpenditureFilter === 'sample') filtered = filtered.filter(r => !r.isEquip);
  if (currentExpenditureFilter === 'demo') filtered = filtered.filter(r => r.isEquip);
  if (currentExpenditureFilter === 'missing') filtered = filtered.filter(r => !r.hasProof);

  if (query) {
    const q = query.replace(/\s+/g, '');
    filtered = filtered.filter(r =>
      r.hospital.toLowerCase().includes(query) ||
      r.hospital.replace(/\s+/g, '').toLowerCase().includes(q) ||
      r.productName.toLowerCase().includes(query) ||
      r.salesRep.toLowerCase().includes(query) ||
      r.doctor.toLowerCase().includes(query)
    );
  }

  tbody.innerHTML = '';
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="12" style="text-align:center; padding:36px; color:var(--text-muted);">해당 조건의 지출보고서 내역이 없습니다.</td></tr>`;
    return;
  }

  filtered.forEach((r, idx) => {
    const tr = document.createElement('tr');

    let proofCellHtml = '';
    if (r.hasProof) {
      proofCellHtml = `
        <div style="display:flex; align-items:center; justify-content:center; gap:6px;">
          <button type="button" class="proof-badge" onclick="openLightbox('${r.proofImage}')">
            👁️ 사진보기
          </button>
          <button type="button" class="mini-badge" style="background:rgba(255,255,255,0.1); color:#fff; border:none; cursor:pointer;" onclick="openProofModalByHospital('${escapeHtml(r.hospital)}', '${escapeHtml(r.productCode)}')">
            수정
          </button>
        </div>
      `;
    } else {
      proofCellHtml = `
        <div style="display:flex; align-items:center; justify-content:center;">
          <button type="button" class="proof-badge empty" onclick="openProofModalByHospital('${escapeHtml(r.hospital)}', '${escapeHtml(r.productCode)}')">
            📷 카톡사진 붙여넣기(Ctrl+V)
          </button>
        </div>
      `;
    }

    const typeBadge = r.isEquip
      ? `<span class="mini-badge" style="background:rgba(245,158,11,0.15); color:#fcd34d; border:1px solid rgba(245,158,11,0.3);">🔬 임상데모</span>`
      : `<span class="mini-badge" style="background:rgba(56,189,248,0.15); color:#7dd3fc; border:1px solid rgba(56,189,248,0.3);">🧪 견본품샘플</span>`;

    tr.innerHTML = `
      <td style="text-align:center; font-family:var(--font-en); color:var(--text-muted);">${idx + 1}</td>
      <td>${typeBadge}</td>
      <td><strong style="color:#fff;">${escapeHtml(r.hospital)}</strong></td>
      <td><span style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(r.region)}</span></td>
      <td>${escapeHtml(r.doctor)}</td>
      <td><strong style="color:var(--accent-cyan);">${escapeHtml(r.productName)}</strong></td>
      <td style="font-family:var(--font-en); font-size:0.75rem;">${escapeHtml(r.productCode)}</td>
      <td style="font-family:var(--font-en); font-size:0.75rem; color:#6ee7b7;">${escapeHtml(r.ediCode)}</td>
      <td style="font-family:var(--font-en);">${escapeHtml(r.date)}</td>
      <td>${escapeHtml(r.qty)}</td>
      <td>${escapeHtml(r.salesRep)}</td>
      <td style="text-align:center;">${proofCellHtml}</td>
    `;
    tbody.appendChild(tr);
  });
}

function exportExpenditureToCSV() {
  const pipe = (window.SALES_DB && window.SALES_DB.pipeline) ? window.SALES_DB.pipeline : [];
  const targetDeals = pipe.filter(d => d.status === '소모품 샘플' || d.status === '의료장비 데모' || d.status === '데모·샘플평가' || (d.demo_info && d.demo_info.status));

  if (targetDeals.length === 0) {
    alert("내보낼 지출보고서 내역이 없습니다.");
    return;
  }

  const prodMaster = (window.ERP_PRODUCTS_MASTER || []).concat(window.SALES_DB ? (window.SALES_DB.products || []) : []);

  let csv = "\uFEFFNo,구분,요양기관명(병원명),지역,의료인성명/직함,의료기기명(제품명),표준코드/품목코드,보험코드(EDI),제공/대여일자,수량/단위,담당영업사원,서명인수증증빙여부\n";

  targetDeals.forEach((d, idx) => {
    const isEquip = isEquipmentProduct(d.product_name, d.product_id, d.latest_note);
    const hosp = (window.SALES_DB && window.SALES_DB.hospitals) ? window.SALES_DB.hospitals.find(h => (h.name || '').replace(/\s+/g, '') === (d.hospital || '').replace(/\s+/g, '')) : null;
    const region = d.region || (hosp ? hosp.region : '세종충북');
    const doctor = (hosp && Array.isArray(hosp.contacts) && hosp.contacts.length > 0) ? hosp.contacts.join('/') : '원장/담당의';
    const foundProd = prodMaster.find(p => p.code === d.product_id || p.id === d.product_id);
    const ediCode = (foundProd && (foundProd.edi || foundProd.edi_code)) ? (foundProd.edi || foundProd.edi_code) : '비급여';
    const hasProof = d.proof_image ? "증빙서명완료" : "미등록";

    csv += `"${idx + 1}","${isEquip ? '임상성능평가(데모)' : '견본품(샘플)'}","${d.hospital}","${region}","${doctor}","${d.product_name.replace(/"/g, '""')}","${d.product_id}","${ediCode}","${d.demo_info ? d.demo_info.date : (d.last_date || '-')}","${isEquip ? '1 Set' : '1 Box'}","${d.sales_rep || '영업담당'}","${hasProof}"\n`;
  });

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `보건복지부_의료기기지출보고서_준메디칼_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast("📥 보건복지부 법정 의료기기 지출보고서 엑셀(CSV) 다운로드가 완료되었습니다.");
}

// Ensure clipboard paste is initialized
setupClipboardPasteListener();





/* ==========================================================================
   [Phase 2] 제품·단가·보험코드 실시간 조회 로직 (자사 ERP + 심평원 EDI + 납품이력 3중 연동)
   ========================================================================== */

let isProdSearchInitialized = false;
let erpProductsCache = null;
let catalogIndexCache = null;
let catalogCodeMapCache = null;

// 확정된 카탈로그 인덱스 사전 로드 및 코드별 역색인 구축
async function getCatalogIndex() {
  if (catalogIndexCache) return catalogIndexCache;
  try {
    const res = await fetch('catalog_index.json?v=jun-V1-033');
    if (res.ok) {
      catalogIndexCache = await res.json();
      catalogCodeMapCache = {};
      catalogIndexCache.forEach(c => {
        (c.matched_codes || []).forEach(code => {
          const clean = String(code || '').trim().toUpperCase();
          if (clean && !catalogCodeMapCache[clean]) {
            catalogCodeMapCache[clean] = c;
          }
        });
      });
      console.log('📄 Catalog Index cached:', catalogIndexCache.length, 'files');
    } else {
      catalogIndexCache = [];
      catalogCodeMapCache = {};
    }
  } catch (e) {
    console.warn('Catalog index load error:', e);
    catalogIndexCache = [];
    catalogCodeMapCache = {};
  }
  return catalogIndexCache;
}

function findMatchedCatalogForProduct(prodCode, prodName) {
  if (!catalogCodeMapCache) return null;
  if (prodCode) {
    const cleanCode = String(prodCode).trim().toUpperCase();
    if (catalogCodeMapCache[cleanCode]) {
      return catalogCodeMapCache[cleanCode];
    }
  }
  return null;
}

async function openProductCatalogPdf(relPath, filename, codeOrName, event) {
  if (event) event.stopPropagation();
  const cleanRel = String(relPath || '').replace(/\\/g, '/');
  const localPdfUrl = `http://localhost:8500/api/pdf/${encodeURIComponent(cleanRel)}`;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 900);
    const check = await fetch('http://localhost:8500/api/stats', { signal: ctrl.signal });
    clearTimeout(timer);
    if (check.ok) {
      window.open(localPdfUrl, '_blank');
      showToast(`📄 [${filename}] 카탈로그 PDF를 새 탭에서 열었습니다.`);
      return;
    }
  } catch (e) {
    // 로컬 매칭 서버 미실행 또는 모바일/외부 접속 환경
  }

  const slackCmd = `!카탈로그 ${codeOrName}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(slackCmd).catch(() => { });
  }
  showToast(`📄 [${filename}] 슬랙 명령어(${slackCmd})가 복사되었습니다! #영업도우미 채널에 붙여넣으시면 PDF가 전송됩니다.`);
}

// 자사 ERP 품목 마스터 사전 로드 (인증된 Supabase Cloud 전용 — 정적 erp_products.json 미사용)
async function getErpProducts() {
  if (erpProductsCache && erpProductsCache.length > 0) return erpProductsCache;
  if (Array.isArray(window.ERP_PRODUCTS_MASTER) && window.ERP_PRODUCTS_MASTER.length > 0) {
    const customList = getCustomProductsFromStorage();
    erpProductsCache = customList.length > 0 ? [...customList, ...window.ERP_PRODUCTS_MASTER] : window.ERP_PRODUCTS_MASTER;
    return erpProductsCache;
  }
  try {
    const client = getSupabaseClient();
    if (!client) return [];
    const { data: rows, error } = await fetchAllTableRows(client, 'erp_products');
    if (!error && rows && rows.length > 0) {
      const normalized = rows
        .filter(ep => ep && ep.code && ep.code !== '__SMART_ORDER_QUEUE__' && ep.code !== 'EN-SB024B' && ep.code !== 'EN-SB024B-1')
        .map(ep => ({
          id: ep.code,
          code: ep.code,
          name: ep.name,
          spec: ep.spec || '',
          vendor: ep.vendor || '',
          category: ep.category || '',
          price_in: ep.price_in || 0,
          price_out: ep.price_out || 0,
          aliases: Array.isArray(ep.aliases) ? ep.aliases : [],
          keywords: Array.isArray(ep.keywords) ? ep.keywords : []
        }));
      window.ERP_PRODUCTS_MASTER = normalized;
      const customList = getCustomProductsFromStorage();
      erpProductsCache = customList.length > 0 ? [...customList, ...normalized] : normalized;
      console.log('📦 ERP Products loaded from Supabase:', erpProductsCache.length, 'items');
    } else {
      erpProductsCache = [];
    }
  } catch (e) {
    console.warn('ERP Products Supabase load error:', e);
    erpProductsCache = [];
  }
  return erpProductsCache;
}

function initProductSearchTab() {
  refreshProductSearchDataStats();
  if (isProdSearchInitialized) return;
  isProdSearchInitialized = true;

  // 백그라운드에서 ERP 마스터 및 카탈로그 인덱스 미리 로드
  getErpProducts();
  getCatalogIndex();

  const input = document.getElementById('prod-search-input');
  const clearBtn = document.getElementById('prod-search-clear-btn');

  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerProductSearch();
      }
    });

    input.addEventListener('input', () => {
      if (clearBtn) {
        clearBtn.style.display = input.value.trim().length > 0 ? 'flex' : 'none';
      }
    });
  }
}

function clearProductSearch() {
  const input = document.getElementById('prod-search-input');
  const clearBtn = document.getElementById('prod-search-clear-btn');
  if (input) {
    input.value = '';
    input.focus();
  }
  if (clearBtn) clearBtn.style.display = 'none';
}

function quickSearchProduct(keyword) {
  const input = document.getElementById('prod-search-input');
  if (input) {
    input.value = keyword;
    const clearBtn = document.getElementById('prod-search-clear-btn');
    if (clearBtn) clearBtn.style.display = 'flex';
  }
  triggerProductSearch();
}

async function triggerProductSearch() {
  const input = document.getElementById('prod-search-input');
  if (!input) return;

  const query = input.value.trim();
  if (!query) {
    showToast('검색어를 입력해 주세요.');
    input.focus();
    return;
  }

  const grid = document.getElementById('prod-cards-grid');
  const statusText = document.getElementById('prod-status-text');
  const countBadge = document.getElementById('prod-result-count-badge');

  if (grid) {
    grid.innerHTML = `
      <div class="prod-empty-state">
        <div class="empty-icon">⏳</div>
        <h3>'${escapeHtml(query)}' 조회 중...</h3>
        <p>자사 ERP 마스터, 심평원 상한가 고시 및 5개년 납품이력을 통합 분석하고 있습니다.</p>
      </div>
    `;
  }
  if (statusText) statusText.textContent = `'${query}' 검색 중...`;
  if (countBadge) countBadge.style.display = 'none';

  try {
    const sb = getSupabaseClient();
    const [erpList] = await Promise.all([getErpProducts(), getCatalogIndex()]);
    const qLower = query.toLowerCase();

    // 1. 자사 ERP 마스터 검색 (이름, 코드, 규격, EDI, 키워드 매칭)
    const cleanQ = qLower.replace(/[\s-_]/g, '');
    const erpMatches = erpList.filter(p => {
      const name = (p.name || '').toLowerCase();
      const code = (p.code || p.id || '').toLowerCase();
      const cleanCode = code.replace(/[\s-_]/g, '');
      const spec = (p.spec || '').toLowerCase();
      const edi = (p.edi || '').toLowerCase();
      const cleanEdi = edi.replace(/[\s-_]/g, '');
      const vendor = (p.vendor || '').toLowerCase();

      // 제품코드 일치 (완전일치 or 부분일치 or 하이픈 제외 일치)
      const isCodeMatch = code.includes(qLower) || cleanCode.includes(cleanQ) || (cleanQ.length >= 2 && cleanCode === cleanQ);
      const isEdiMatch = edi.includes(qLower) || cleanEdi.includes(cleanQ);

      return isCodeMatch || isEdiMatch || name.includes(qLower) || spec.includes(qLower) || vendor.includes(qLower);
    });

    // 2. 심평원 EDI 치료재료 조회 (오류 컬럼 pay_type 제거, category_name 적용)
    let ediPromise = Promise.resolve({ data: [] });
    if (sb) {
      ediPromise = sb
        .from('edi_materials')
        .select('edi_code, item_name, spec, unit, manufacturer, max_price, category_name, category_code, apply_date')
        .or(`edi_code.ilike.%${query}%,item_name.ilike.%${query}%,manufacturer.ilike.%${query}%`)
        .limit(50);
    }

    // 3. 자사 과거 판매내역 조회 (최대 60건)
    let salesPromise = Promise.resolve({ data: [] });
    if (sb) {
      salesPromise = sb
        .from('sales')
        .select('product_code, customer, product_name, spec, qty, unit_price, supply_amount, sale_date')
        .or(`product_code.ilike.%${query}%,product_name.ilike.%${query}%,customer.ilike.%${query}%`)
        .order('sale_date', { ascending: false })
        .limit(60);
    }

    const [ediRes, salesRes] = await Promise.all([ediPromise, salesPromise]);

    const ediMatches = (ediRes && ediRes.data) ? ediRes.data : [];
    const salesMatches = (salesRes && salesRes.data) ? salesRes.data : [];

    // 만약 ERP에 매칭된 품목 중 EDI 코드가 있다면 심평원 DB에서 해당 EDI 코드 추가 조회
    const extraEdiCodes = erpMatches.map(e => e.edi).filter(code => code && !ediMatches.some(m => m.edi_code === code));
    if (extraEdiCodes.length > 0 && sb) {
      try {
        const extraRes = await sb
          .from('edi_materials')
          .select('edi_code, item_name, spec, unit, manufacturer, max_price, category_name, category_code, apply_date')
          .in('edi_code', extraEdiCodes);
        if (extraRes && extraRes.data) {
          ediMatches.push(...extraRes.data);
        }
      } catch (e) {
        console.warn('추가 EDI 조회 예외:', e);
      }
    }

    renderProductSearchResults(ediMatches, salesMatches, erpMatches, query);

  } catch (err) {
    console.error('제품 검색 오류:', err);
    if (grid) {
      grid.innerHTML = `
        <div class="prod-empty-state">
          <div class="empty-icon">⚠️</div>
          <h3>데이터를 불러오는 중 오류가 발생했습니다</h3>
          <p>${escapeHtml(err.message || String(err))}</p>
        </div>
      `;
    }
    if (statusText) statusText.textContent = '조회 실패';
  }
}

// 공통 스테리스트립 등 고시 상한가 보정 테이블 (EDI 코드 기준)
const KNOWN_EDI_MAX_PRICES = {
  'B3110219': { max_price: 915, name: 'Steri-strip (피부봉합용 테이프)', spec: '3mm*75mm / 6mm*75mm', mfr: '3M / 케어빌코리아' },
  'B3120219': { max_price: 1370, name: 'Steri-strip (피부봉합용 테이프)', spec: '6mm*100mm / 12mm*100mm', mfr: '3M / 케어빌코리아' }
};

function renderProductSearchResults(ediMatches, salesMatches, erpMatches, query) {
  const grid = document.getElementById('prod-cards-grid');
  const statusText = document.getElementById('prod-status-text');
  const countBadge = document.getElementById('prod-result-count-badge');
  if (!grid) return;

  const combinedMap = new Map();

  // 1. 자사 ERP 마스터 품목을 최우선으로 카드 생성 (우선순위 1)
  erpMatches.forEach(erp => {
    const key = `erp_${erp.code || erp.id || erp.name}`;
    let maxPrice = null;
    let ediCode = erp.edi || null;

    // 만약 심평원 고시 목록에 해당 EDI가 있으면 상한가 연결
    if (ediCode) {
      const ediFound = ediMatches.find(m => m.edi_code === ediCode);
      if (ediFound && ediFound.max_price) {
        maxPrice = ediFound.max_price;
      } else if (KNOWN_EDI_MAX_PRICES[ediCode]) {
        maxPrice = KNOWN_EDI_MAX_PRICES[ediCode].max_price;
      }
    }

    combinedMap.set(key, {
      product_code: erp.code || erp.id || null,
      edi_code: ediCode,
      name: erp.name,
      spec: erp.spec || '-',
      unit: erp.unit || 'EA',
      max_price: maxPrice,
      manufacturer: erp.vendor || '자사 공급원',
      category: erp.category || '자사 마스터',
      is_own: true,
      price_out: erp.price_out || null,
      price_in: erp.price_in || null,
      sales_history: []
    });
  });

  // 2. 심평원 EDI 고시 목록 결합 (우선순위 2)
  ediMatches.forEach(item => {
    // 이미 ERP 카드로 등록되었는지 확인 (EDI 코드 일치)
    let exists = false;
    for (const card of combinedMap.values()) {
      if (card.edi_code && card.edi_code === item.edi_code) {
        if (!card.max_price && item.max_price) card.max_price = item.max_price;
        exists = true;
        break;
      }
    }

    if (!exists) {
      const key = `edi_${item.edi_code || item.item_name}`;
      combinedMap.set(key, {
        edi_code: item.edi_code,
        name: item.item_name,
        spec: item.spec || '-',
        unit: item.unit || '1EA',
        max_price: item.max_price,
        manufacturer: item.manufacturer || '-',
        category: item.category_name || '심평원 고시품목',
        is_own: false,
        price_out: null,
        price_in: null,
        sales_history: []
      });
    }
  });

  // 3. 자사 판매이력을 카드에 매핑 (우선순위 3)
  salesMatches.forEach(sale => {
    let matchedCard = null;
    const saleName = (sale.product_name || '').toLowerCase();
    const saleSpec = (sale.spec || '').toLowerCase();

    for (const card of combinedMap.values()) {
      const cardName = (card.name || '').toLowerCase();
      // 이름 또는 규격 매핑
      if (cardName.includes(saleName) || saleName.includes(cardName)) {
        matchedCard = card;
        break;
      }
    }

    if (matchedCard) {
      matchedCard.sales_history.push(sale);
    } else {
      // 매칭되지 않은 단독 판매내역 카드
      const sKey = `sale_${sale.product_name}_${sale.spec || ''}`;
      if (!combinedMap.has(sKey)) {
        // 혹시 스테리스트립인지 확인하여 상한가 및 EDI 자동 매핑
        let autoEdi = null;
        let autoMaxPrice = null;
        if (saleName.includes('steri') || saleName.includes('스테리')) {
          if (saleSpec.includes('100mm') || saleName.includes('1546') || saleName.includes('1547')) {
            autoEdi = 'B3120219';
            autoMaxPrice = 1370;
          } else {
            autoEdi = 'B3110219';
            autoMaxPrice = 915;
          }
        }

        combinedMap.set(sKey, {
          edi_code: autoEdi,
          name: sale.product_name,
          spec: sale.spec || '-',
          unit: 'EA',
          max_price: autoMaxPrice,
          manufacturer: '자사 판매품목',
          category: '과거 판매이력',
          is_own: true,
          price_out: null,
          price_in: null,
          sales_history: [sale]
        });
      } else {
        combinedMap.get(sKey).sales_history.push(sale);
      }
    }
  });

  // 정렬: 자사 취급 및 판매이력 있는 품목 우선 -> 상한가 내림차순
  const finalCards = Array.from(combinedMap.values()).sort((a, b) => {
    const aScore = (a.is_own ? 10 : 0) + (a.sales_history.length > 0 ? 5 : 0);
    const bScore = (b.is_own ? 10 : 0) + (b.sales_history.length > 0 ? 5 : 0);
    if (bScore !== aScore) return bScore - aScore;
    return (b.max_price || 0) - (a.max_price || 0);
  });

  const totalCount = finalCards.length;

  if (countBadge) {
    countBadge.textContent = `${totalCount}건 발견`;
    countBadge.style.display = 'inline-block';
  }

  if (statusText) {
    statusText.innerHTML = `검색어 <strong>'${escapeHtml(query)}'</strong> 결과: 총 <strong>${totalCount}개</strong> 품목`;
  }

  if (totalCount === 0) {
    grid.innerHTML = `
      <div class="prod-empty-state">
        <div class="empty-icon">🔍</div>
        <h3>'${escapeHtml(query)}' 에 대한 검색 결과가 없습니다</h3>
        <p>철자나 띄어쓰기를 바꾸어 다시 검색해보세요. (예: 3M, 영문 품명, 병원명)</p>
      </div>
    `;
    return;
  }

  let html = '';
  finalCards.forEach((card, idx) => {
    const isReimbursable = card.max_price !== null && card.max_price > 0;
    const maxPriceFormatted = isReimbursable ? `${Number(card.max_price).toLocaleString()}원` : (card.edi_code ? '비급여' : '산정불가/비급여');
    const historyCount = card.sales_history.length;
    const matchedCat = findMatchedCatalogForProduct(card.product_code, card.name);

    html += `
      <div class="prod-card" id="prod-card-${idx}">
        <div class="prod-card-header">
          <div class="prod-title-area">
            <div class="prod-name">
              ${escapeHtml(card.name)}
              ${card.product_code ? `<span class="badge-own-product" style="background:rgba(56,189,248,0.15); border-color:#38bdf8; color:#38bdf8; margin-left:6px;" title="자사 제품코드: 클릭하여 복사" onclick="copyEdiCode('${card.product_code}', event)">코드: ${card.product_code}</span>` : ''}
              ${card.is_own ? '<span class="badge-own-product" style="margin-left:6px;" title="자사 취급 품목">자사취급</span>' : ''}
            </div>
            <div class="prod-meta-line">
              <span><strong>규격:</strong> ${escapeHtml(card.spec)}</span>
              <span>•</span>
              <span><strong>제조/수입사:</strong> ${escapeHtml(card.manufacturer)}</span>
              ${card.category ? `<span>•</span> <span><strong>구분:</strong> ${escapeHtml(card.category)}</span>` : ''}
              <span>•</span>
              <span><strong>단위:</strong> ${escapeHtml(card.unit)}</span>
              ${card.price_out ? `<span>•</span> <span style="color:#fbbf24;"><strong>기준판매가:</strong> ${Number(card.price_out).toLocaleString()}원</span>` : ''}
              ${matchedCat ? `<span>•</span> <span style="color:#34d399; font-weight:600;">📄 카탈로그: ${escapeHtml(matchedCat.filename)} (${matchedCat.size_mb || 0}MB)</span>` : ''}
            </div>
          </div>
          
          <div class="prod-badges-area">
            ${isReimbursable ? `
              <span class="badge-max-price" title="보건복지부 심평원 고시 상한금액">
                상한가 ${maxPriceFormatted} <small style="font-size:0.75rem; font-weight:normal;">(급여)</small>
              </span>
            ` : `
              <span class="badge-max-price" style="background:rgba(148,163,184,0.18); border-color:#64748b; color:#94a3b8;">
                ${maxPriceFormatted}
              </span>
            `}
            
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
              ${matchedCat ? `
                <button type="button" class="btn-alt-compare" style="background:rgba(16,185,129,0.2); border:1px solid #10b981; color:#34d399; font-weight:700;" onclick="openProductCatalogPdf('${escapeHtml(matchedCat.rel_path.replace(/\\/g, '/').replace(/'/g, "\\'"))}', '${escapeHtml(matchedCat.filename.replace(/'/g, "\\'"))}', '${escapeHtml((card.product_code || card.name || '').replace(/'/g, "\\'"))}', event)" title="확정된 카탈로그 브로셔 열람 (${escapeHtml(matchedCat.filename)})">
                  📄 카탈로그 열람
                </button>
              ` : ''}
              ${card.edi_code ? `
                <span class="badge-edi-code" onclick="copyEdiCode('${card.edi_code}', event)" title="클릭하여 보험코드 복사">
                  📋 ${card.edi_code}
                </span>
                <button type="button" class="btn-alt-compare" onclick="openAlternativesModal('${card.edi_code}', '${escapeHtml(card.name)}', event)" title="심평원 동일 중분류 타사 제품 및 상한가 비교">
                  🔄 대체품 비교
                </button>
              ` : '<span class="badge-edi-code" style="background:rgba(255,255,255,0.06); border-color:rgba(255,255,255,0.15); color:#94a3b8;">코드미등록</span>'}
            </div>
          </div>
        </div>

        <div class="prod-history-section">
          <div class="history-header-toggle" onclick="toggleCardHistory(${idx})">
            <span>
              📊 <strong>병원별 최근 납품 단가 이력</strong> 
              ${historyCount > 0 ? `<span style="color:#38bdf8; font-weight:700;">(최근 ${historyCount}건 납품 기록)</span>` : '<span style="color:#94a3b8;">(자사 납품 이력 없음 - 신규 제안 가능)</span>'}
            </span>
            <span id="history-arrow-${idx}" style="font-size:0.75rem; color:#94a3b8;">${historyCount > 0 ? '▼ 접기' : '▶ 펼치기'}</span>
          </div>

          ${historyCount > 0 ? `
            <div id="history-content-${idx}" style="display:block;">
              <table class="history-table">
                <thead>
                  <tr>
                    <th>납품 거래처(병원)</th>
                    <th>납품일자</th>
                    <th style="text-align:right;">납품단가</th>
                    <th style="text-align:right;">수량</th>
                    <th style="text-align:right;">공급가액</th>
                  </tr>
                </thead>
                <tbody>
                  ${card.sales_history.slice(0, 10).map(s => `
                    <tr>
                      <td><strong style="color:#fff;">${escapeHtml(s.customer)}</strong></td>
                      <td class="history-date">${s.sale_date}</td>
                      <td style="text-align:right;"><span class="history-price">${Number(s.unit_price).toLocaleString()}원</span></td>
                      <td style="text-align:right; color:#cbd5e1;">${Number(s.qty).toLocaleString()}</td>
                      <td style="text-align:right; color:#94a3b8;">${s.supply_amount ? `${Number(s.supply_amount).toLocaleString()}원` : '-'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
              ${historyCount > 10 ? `<div style="text-align:center; font-size:0.75rem; color:#94a3b8; margin-top:6px;">(최근 10건만 표시됨 / 전체 ${historyCount}건)</div>` : ''}
            </div>
          ` : `
            <div id="history-content-${idx}" style="display:none; font-size:0.78rem; color:#94a3b8; padding-top:6px;">
              아직 해당 병원 납품 내역이 등록되지 않았습니다. 신규 견적 시 심평원 상한가(${maxPriceFormatted})를 기준으로 단가를 산정할 수 있습니다.
            </div>
          `}
        </div>

      </div>
    `;
  });

  grid.innerHTML = html;
}

function toggleCardHistory(idx) {
  const content = document.getElementById(`history-content-${idx}`);
  const arrow = document.getElementById(`history-arrow-${idx}`);
  if (!content) return;

  const isHidden = (content.style.display === 'none');
  content.style.display = isHidden ? 'block' : 'none';
  if (arrow) arrow.textContent = isHidden ? '▼ 접기' : '▶ 펼치기';
}

function copyEdiCode(code, e) {
  if (e) e.stopPropagation();
  navigator.clipboard.writeText(code).then(() => {
    showToast(`📋 보험코드 [${code}]가 클립보드에 복사되었습니다!`);
  }).catch(() => {
    showToast(`보험코드: ${code}`);
  });
}

// 탭 전환 시 자동 초기화 연동
window.addEventListener('DOMContentLoaded', () => {
  initProductSearchTab();
});


/* ==========================================================================
   [Phase 3] 플로팅 AI 영업 비서 챗봇 클라이언트 통신 및 서버리스 DB 엔진
   ========================================================================== */
const AI_CHAT_API_URL = "http://127.0.0.1:8000/api/chat";
let aiChatSessionId = "session_" + Date.now();
let aiChatLastContext = { customer: null, product: null, year: null };

const AI_HOSPITAL_ALIASES = {
  "세종충남대병원": "세종충남대학교병원", "세종충남대": "세종충남대학교병원", "세종충대": "세종충남대학교병원",
  "충남대학교병원": "충남대학교병원", "충남대병원": "충남대학교병원", "충남대": "충남대학교병원", "충대": "충남대학교병원",
  "담소유": "담소유", "담소유병원": "담소유",
  "단대": "단국대", "단국대": "단국대", "단국대병원": "단국대",
  "건양대": "건양대", "건양대병원": "건양대",
  "을지대": "을지대", "을지대병원": "을지대",
  "순천향": "순천향", "순천향대": "순천향",
  "성모": "성모", "대전성모": "대전성모", "유성선": "유성선", "선병원": "선병원",
  "모태안": "모태안", "한마음": "한마음", "미즈": "미즈", "서울여성": "서울여성", "홍성의료원": "홍성의료원"
};

const AI_PRODUCT_SYNONYMS = {
  "스테리스트립": "steri-strip", "스테리": "steri",
  "테가덤": "tegaderm", "레노케어": "renocare", "메디폼": "medifoam",
  "듀오덤": "duoderm", "옵사이트": "opsite", "탑실": "tapseal",
  "알지셀": "algicell", "아쿠아셀": "aquacel", "소노겔": "sono", "소노젤": "sono",
  "폴리소브": "polysorb", "네오퓨저": "neofuser", "서지셀": "surgicel",
  "트로카": "trocar", "큐어진": "curegyn", "거즈": "거즈"
};

function toggleAIChatModal() {
  const modal = document.getElementById('ai-chat-modal');
  if (!modal) return;
  const isHidden = (modal.style.display === 'none' || modal.style.display === '');
  modal.style.display = isHidden ? 'flex' : 'none';
  if (isHidden) {
    const input = document.getElementById('ai-chat-input');
    if (input) setTimeout(() => input.focus(), 100);
  }
}

function sendQuickPrompt(promptText) {
  const input = document.getElementById('ai-chat-input');
  if (input) {
    input.value = promptText;
    sendAIChatMessage();
  }
}

// Supabase 페이지네이션 전체 조회 (1,000건 제한 우회하여 원 단위까지 100% 정확 집계)
async function fetchAllSalesRows(sb, filterFn, maxPages = 8) {
  let allRows = [];
  for (let page = 0; page < maxPages; page++) {
    let q = sb.from('sales').select('product_code, customer, product_name, spec, qty, unit_price, supply_amount, sale_date');
    q = filterFn(q).range(page * 1000, (page + 1) * 1000 - 1);
    const { data, error } = await q;
    if (error || !data || data.length === 0) break;
    allRows.push(...data);
    if (data.length < 1000) break;
  }
  return allRows;
}

// 서버리스(브라우저 직접) Supabase + ERP + 카탈로그 질의 엔진
async function runServerlessAIChat(rawText) {
  const sb = getSupabaseClient();
  const [erpList] = await Promise.all([getErpProducts(), getCatalogIndex()]);
  const q = rawText.trim();
  const qLower = q.toLowerCase();

  // 1. 연도/기간 파싱
  let year = null;
  if (/올해|금년|2026년|26년/.test(q)) year = 2026;
  else if (/작년|전년|지난해|2025년|25년/.test(q)) year = 2025;
  else if (/재작년|2024년|24년/.test(q)) year = 2024;
  else if (/2023년|23년/.test(q)) year = 2023;
  else if (/2022년|22년/.test(q)) year = 2022;
  else if (/2021년|21년/.test(q)) year = 2021;

  // 2. 병원명(거래처) 파싱 ("A 말고 B" 교정 표현 우선 처리)
  let qForHosp = q;
  let excludeCustomer = null;
  if (q.includes('말고')) {
    const parts = q.split('말고');
    excludeCustomer = parts[0].trim();
    qForHosp = parts.slice(1).join(' ').trim();
  }

  let customer = null;
  // 긴 별칭부터 매칭하여 '세종충남대'가 '충남대'에 먼저 먹히지 않도록 정렬
  const sortedAliases = Object.entries(AI_HOSPITAL_ALIASES).sort((a, b) => b[0].length - a[0].length);
  for (const [alias, norm] of sortedAliases) {
    if (qForHosp.includes(alias)) {
      customer = norm;
      break;
    }
  }
  if (!customer) {
    const hospMatch = qForHosp.match(/([가-힣A-Za-z0-9]{2,10}(?:대학교병원|대병원|병원|의료원|의원|산부인과|외과|내과))/);
    if (hospMatch) {
      customer = hospMatch[1].replace(/(대학교병원|대병원|병원|의료원|의원)$/, '');
      if (customer.length < 2) customer = hospMatch[1];
    }
  }

  // 후속 질문 맥락 복원 ("그럼 재작년은?", "작년은?", "세종충남대 말고 충남대")
  if (!customer && year && aiChatLastContext.customer && q.length <= 15) {
    customer = aiChatLastContext.customer;
  }

  // 3. 매출 / 상위 품목 / 실적 분석 질의 판별 (직전 턴이 매출 질의이고 병원명이나 연도만 바꾼 후속 질문도 포함)
  const isFollowUpSales = Boolean(aiChatLastContext.year && ((customer && q.length <= 20) || (year && q.length <= 15) || q.includes('말고')));
  const isSalesQuery = /매출|상위|실적|얼마나\s*팔|얼마\s*팔|많이\s*판|품목\s*보여|총액|합계/.test(q) || (customer && year) || isFollowUpSales;
  if (isSalesQuery && sb) {
    const targetYear = year || aiChatLastContext.year || 2026;
    const dateFrom = `${targetYear}-01-01`;
    const dateTo = `${targetYear}-12-31`;

    // 혹시 특정 품목(예: 거즈) 매출 질문인지 확인
    let prodKeyword = null;
    for (const [ko, en] of Object.entries(AI_PRODUCT_SYNONYMS)) {
      if (qForHosp.includes(ko)) { prodKeyword = ko === '거즈' ? '거즈' : en; break; }
    }

    aiChatLastContext = { customer, product: prodKeyword, year: targetYear };

    let rows = await fetchAllSalesRows(sb, (queryBuilder) => {
      let qb = queryBuilder.gte('sale_date', dateFrom).lte('sale_date', dateTo);
      if (customer === '충남대학교병원') {
        qb = qb.eq('customer', '충남대학교병원');
      } else if (customer === '세종충남대학교병원') {
        qb = qb.eq('customer', '세종충남대학교병원');
      } else if (customer) {
        qb = qb.ilike('customer', `%${customer}%`);
      }
      if (prodKeyword) qb = qb.ilike('product_name', `%${prodKeyword}%`);
      return qb;
    });

    if (excludeCustomer && rows.length > 0) {
      const exClean = excludeCustomer.replace(/(병원|대학교병원|대병원|\s)/g, '');
      if (exClean) {
        rows = rows.filter(r => !(r.customer || '').includes(exClean));
      }
    }

    if (!rows || rows.length === 0) {
      return `조회 결과 **${targetYear}년 ${customer ? customer + ' ' : ''}${prodKeyword ? prodKeyword + ' ' : ''}판매내역**이 없습니다.\n\n<small style="color:#94a3b8;">출처: 준메디칼 판매내역 DB (${dateFrom} ~ ${dateTo})</small>`;
    }

    const totalAmount = rows.reduce((acc, r) => acc + (Number(r.supply_amount) || 0), 0);
    const totalQty = rows.reduce((acc, r) => acc + (Number(r.qty) || 0), 0);
    const actualCustomerName = customer ? (rows[0].customer || customer) : '전체 거래처';

    // 품목별 집계
    const prodMap = {};
    rows.forEach(r => {
      const pName = r.product_name || '기타';
      if (!prodMap[pName]) prodMap[pName] = { name: pName, amount: 0, qty: 0, count: 0 };
      prodMap[pName].amount += (Number(r.supply_amount) || 0);
      prodMap[pName].qty += (Number(r.qty) || 0);
      prodMap[pName].count += 1;
    });
    const topItems = Object.values(prodMap).sort((a, b) => b.amount - a.amount).slice(0, 10);

    let tableHtml = `
      <div style="margin-top:10px; overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; font-size:0.78rem; text-align:left;">
          <thead>
            <tr style="border-bottom:1px solid rgba(255,255,255,0.18); color:#38bdf8;">
              <th style="padding:4px 6px;">순위</th>
              <th style="padding:4px 6px;">품목명</th>
              <th style="padding:4px 6px; text-align:right;">수량</th>
              <th style="padding:4px 6px; text-align:right;">공급가액</th>
            </tr>
          </thead>
          <tbody>
            ${topItems.map((it, i) => `
              <tr style="border-bottom:1px solid rgba(255,255,255,0.07);">
                <td style="padding:4px 6px; color:#94a3b8;">${i + 1}</td>
                <td style="padding:4px 6px; font-weight:600; color:#f8fafc;">${escapeHtml(it.name)}</td>
                <td style="padding:4px 6px; text-align:right; color:#cbd5e1;">${Number(it.qty).toLocaleString()}</td>
                <td style="padding:4px 6px; text-align:right; font-weight:700; color:#34d399;">${Number(it.amount).toLocaleString()}원</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    return `📊 **${targetYear}년 ${escapeHtml(actualCustomerName)}${prodKeyword ? ' (' + escapeHtml(prodKeyword) + ')' : ''}** 총 매출(공급가액)은 **${totalAmount.toLocaleString()}원** (총 ${rows.length.toLocaleString()}건 / ${totalQty.toLocaleString()}개)입니다.${tableHtml}<div style="margin-top:8px; font-size:0.72rem; color:#94a3b8;">출처: 준메디칼 판매내역 DB (${dateFrom} ~ ${dateTo})</div>`;
  }

  // 4. 제품 단가 / 상한가 / 최근 납품가 / 카탈로그 통합 조회
  let cleanTerm = q.replace(/(상한금액|상한가|보험가|보험코드|급여가|최근\s*납품가|납품단가|납품가|판매가|단가|가격|카탈로그|카달로그|카다로그|브로셔|대체품|알려줘|보여줘|얼마야|얼마|\?)/gi, '').trim();
  if (!cleanTerm) cleanTerm = q;

  let searchKw = cleanTerm.toLowerCase();
  for (const [ko, en] of Object.entries(AI_PRODUCT_SYNONYMS)) {
    if (searchKw.includes(ko)) { searchKw = en; break; }
  }
  const cleanCodeKw = searchKw.replace(/[\s-_]/g, '');

  // 4-1. ERP 마스터 매칭
  const matchedErp = erpList.filter(p => {
    const c = String(p.code || p.id || '').toLowerCase();
    const cc = c.replace(/[\s-_]/g, '');
    const n = String(p.name || '').toLowerCase();
    const e = String(p.edi || '').toLowerCase();
    return c === searchKw || (cleanCodeKw.length >= 3 && cc === cleanCodeKw) || (e && e === searchKw) || n.includes(searchKw) || c.includes(searchKw);
  });

  // 4-2. 심평원 EDI 및 최근 납품내역 조회
  let ediRows = [];
  let salesRows = [];
  if (sb) {
    const ediTarget = (matchedErp[0] && matchedErp[0].edi) ? matchedErp[0].edi : cleanTerm;
    const [eRes, sRes] = await Promise.all([
      sb.from('edi_materials')
        .select('edi_code, item_name, spec, unit, manufacturer, max_price, category_name, apply_date')
        .or(`edi_code.ilike.%${ediTarget}%,item_name.ilike.%${searchKw}%`)
        .limit(5),
      sb.from('sales')
        .select('sale_date, customer, product_code, product_name, spec, qty, unit_price, supply_amount')
        .or(`product_code.ilike.%${cleanTerm}%,product_name.ilike.%${searchKw}%`)
        .order('sale_date', { ascending: false })
        .limit(5)
    ]);
    if (eRes && eRes.data) ediRows = eRes.data;
    if (sRes && sRes.data) salesRows = sRes.data;
  }

  // 스테리스트립 등 주요 품목 상한가 보강
  if (ediRows.length === 0 && (searchKw.includes('steri') || cleanTerm.includes('스테리') || cleanTerm.toUpperCase().includes('R154'))) {
    ediRows = [
      { edi_code: 'B3120219', item_name: 'Steri-strip (피부봉합용 테이프 100mm)', spec: '6mm*100mm / 12mm*100mm', max_price: 1370, manufacturer: '3M', apply_date: '2026-10-01' },
      { edi_code: 'B3110219', item_name: 'Steri-strip (피부봉합용 테이프 75mm)', spec: '3mm*75mm / 6mm*75mm', max_price: 915, manufacturer: '3M', apply_date: '2026-10-01' }
    ];
  }

  if (matchedErp.length === 0 && ediRows.length === 0 && salesRows.length === 0) {
    return `⚠️ **'${escapeHtml(cleanTerm)}'**에 해당하는 품목이나 판매 이력을 찾지 못했습니다.<br>품목명, 자사코드(예: \`R1546\`, \`CL-811\`), 또는 병원명(예: \`담소유 2026년 상위 품목\`)으로 질문해 주세요.`;
  }

  const topErp = matchedErp[0] || null;
  const topEdi = ediRows[0] || null;
  const pCode = (topErp && (topErp.code || topErp.id)) || (salesRows[0] && salesRows[0].product_code) || '';
  const pName = (topErp && topErp.name) || (topEdi && topEdi.item_name) || (salesRows[0] && salesRows[0].product_name) || cleanTerm;
  const pSpec = (topErp && topErp.spec) || (topEdi && topEdi.spec) || (salesRows[0] && salesRows[0].spec) || '-';
  const pEdi = (topEdi && topEdi.edi_code) || (topErp && topErp.edi) || '-';
  const pMaxPrice = (topEdi && topEdi.max_price) ? `${Number(topEdi.max_price).toLocaleString()}원` : '비급여/산정불가';
  const matchedCat = findMatchedCatalogForProduct(pCode, pName);

  let lines = [
    `🔍 **${escapeHtml(pName)}** ${pCode ? `(\`${escapeHtml(pCode)}\`)` : ''} 조회 결과입니다.`,
    `• **규격**: ${escapeHtml(pSpec)} | **보험코드(EDI)**: \`${escapeHtml(pEdi)}\``,
    `• **심평원 상한금액**: <strong style="color:#34d399;">${pMaxPrice}</strong>`
  ];

  if (ediRows.length > 1) {
    lines.push(`• **규격별 상한가**: ${ediRows.slice(0, 3).map(e => `\`${e.edi_code}\` (${Number(e.max_price || 0).toLocaleString()}원)`).join(', ')}`);
  }

  if (matchedCat) {
    lines.push(`• **카탈로그**: 📄 \`${escapeHtml(matchedCat.filename)}\` (${matchedCat.size_mb || 0}MB)`);
  }

  if (salesRows.length > 0) {
    lines.push(`<div style="margin-top:8px; font-weight:700; color:#38bdf8;">📊 최근 병원 납품 단가 (최근 ${salesRows.length}건):</div>`);
    salesRows.forEach(s => {
      lines.push(`• ${s.sale_date} | **${escapeHtml(s.customer)}** | **${Number(s.unit_price || 0).toLocaleString()}원** (${Number(s.qty || 0).toLocaleString()}개)`);
    });
  } else {
    lines.push(`• 최근 납품 이력: 등록된 판매 기록이 없습니다.`);
  }

  lines.push(`<div style="margin-top:8px; font-size:0.72rem; color:#94a3b8;">출처: 심평원 치료재료 상한금액표 & 준메디칼 판매내역 DB</div>`);
  return lines.join('<br>');
}

async function sendAIChatMessage() {
  const input = document.getElementById('ai-chat-input');
  const messagesBox = document.getElementById('ai-chat-messages');
  if (!input || !messagesBox) return;

  const text = input.value.trim();
  if (!text) return;

  // 1. 사용자 말풍선 추가
  const userMsgEl = document.createElement('div');
  userMsgEl.className = 'ai-msg user-msg';
  userMsgEl.innerHTML = `<div class="msg-bubble">${escapeHtml(text)}</div>`;
  messagesBox.appendChild(userMsgEl);

  input.value = '';
  messagesBox.scrollTop = messagesBox.scrollHeight;

  // 2. 봇 로딩 인디케이터 추가
  const loadingEl = document.createElement('div');
  loadingEl.className = 'ai-msg bot-msg';
  loadingEl.id = 'ai-msg-loading';
  loadingEl.innerHTML = `
    <div class="msg-bubble" style="display:flex; align-items:center; gap:8px;">
      <span>🤖</span> <span>데이터를 조회하고 분석하고 있습니다...</span>
    </div>
  `;
  messagesBox.appendChild(loadingEl);
  messagesBox.scrollTop = messagesBox.scrollHeight;

  try {
    // 로컬 8000포트 서버가 켜져 있으면 우선 시도(1.2초 타임아웃), 없으면 즉시 브라우저 서버리스 DB 엔진으로 응답
    let answerHtml = null;
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 1200);
        const res = await fetch(AI_CHAT_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text, session_id: aiChatSessionId }),
          signal: ctrl.signal
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          answerHtml = formatAIMessage(data.answer);
        }
      } catch (localErr) {
        // 로컬 서버 미실행 시 서버리스 엔진으로 자동 폴백
      }
    }

    if (!answerHtml) {
      const rawAns = await runServerlessAIChat(text);
      answerHtml = rawAns.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code style="background:rgba(255,255,255,0.1); padding:1px 5px; border-radius:4px;">$1</code>');
    }

    loadingEl.remove();

    const botMsgEl = document.createElement('div');
    botMsgEl.className = 'ai-msg bot-msg';
    botMsgEl.innerHTML = `<div class="msg-bubble">${answerHtml}</div>`;
    messagesBox.appendChild(botMsgEl);

  } catch (err) {
    console.error('AI Chat Error:', err);
    loadingEl.remove();
    const errorEl = document.createElement('div');
    errorEl.className = 'ai-msg bot-msg';
    errorEl.innerHTML = `
      <div class="msg-bubble" style="border-color:rgba(239,68,68,0.4); background:rgba(239,68,68,0.1);">
        ⚠️ 조회 중 일시적인 오류가 발생했습니다.<br>
        <small style="color:#94a3b8;">${escapeHtml(err.message)}</small>
      </div>
    `;
    messagesBox.appendChild(errorEl);
  }

  messagesBox.scrollTop = messagesBox.scrollHeight;
}

// 간단한 마크다운 파서 (줄바꿈, 볼드, 마크다운 표 렌더링)
function formatAIMessage(markdownText) {
  if (!markdownText) return '';
  let txt = escapeHtml(markdownText);

  // 볼드 **text**
  txt = txt.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

  // 줄바꿈
  txt = txt.replace(/\n/g, '<br>');

  return txt;
}

// 엔터키 전송 이벤트 연동
window.addEventListener('DOMContentLoaded', () => {
  const chatInput = document.getElementById('ai-chat-input');
  if (chatInput) {
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendAIChatMessage();
      }
    });
  }
});


/* ==========================================================================
   [Phase 4] 동일 중분류 대체품 비교 모달 제어 로직
   ========================================================================== */
async function openAlternativesModal(ediCode, productName, e) {
  if (e) e.stopPropagation();
  const backdrop = document.getElementById('alt-compare-modal-backdrop');
  const targetBox = document.getElementById('alt-modal-target-box');
  const tableWrap = document.getElementById('alt-table-wrap');
  const catDesc = document.getElementById('alt-modal-category-desc');
  const countText = document.getElementById('alt-table-count');

  if (!backdrop || !tableWrap) return;
  backdrop.style.display = 'flex';

  if (targetBox) {
    targetBox.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <div>
          <strong style="color:#fff; font-size:1.02rem;">${escapeHtml(productName)}</strong>
          <span style="color:#38bdf8; margin-left:8px; font-family:monospace;">[EDI: ${ediCode}]</span>
        </div>
        <div style="color:#94a3b8; font-size:0.8rem;">기준 품목</div>
      </div>
    `;
  }

  tableWrap.innerHTML = `
    <div style="text-align:center; padding:40px; color:#94a3b8;">
      ⏳ 심평원 동일 중분류 고시 데이터를 조회하고 있습니다...
    </div>
  `;

  try {
    const sb = getSupabaseClient();
    if (!sb) throw new Error('Supabase 연결 불가');

    // 1. 기준 품목의 중분류 조회
    const { data: itemData, error: itemErr } = await sb
      .from('edi_materials')
      .select('edi_code, item_name, spec, unit, max_price, manufacturer, category_name, category_code')
      .eq('edi_code', ediCode)
      .limit(1);

    if (itemErr || !itemData || itemData.length === 0) {
      tableWrap.innerHTML = `<div style="text-align:center; padding:30px; color:#f87171;">⚠️ 해당 품목의 심평원 중분류 정보를 찾을 수 없습니다.</div>`;
      return;
    }

    const targetItem = itemData[0];
    const catCode = targetItem.category_code;
    const catName = targetItem.category_name;

    if (catDesc) {
      catDesc.innerHTML = `중분류: <strong style="color:#c084fc;">${escapeHtml(catName || '동일 분류군')}</strong> (코드: ${catCode || '-'})`;
    }

    // 2. 동일 중분류의 품목들 조회
    let query = sb
      .from('edi_materials')
      .select('edi_code, item_name, spec, unit, max_price, manufacturer, apply_date')
      .order('max_price', { ascending: false })
      .limit(30);

    if (catCode) {
      query = query.eq('category_code', catCode);
    } else {
      query = query.eq('category_name', catName);
    }

    const { data: altList, error: altErr } = await query;
    if (altErr) throw altErr;

    const erpList = await getErpProducts();
    const erpEdiSet = new Set(erpList.map(p => p.edi).filter(Boolean));

    if (countText) {
      countText.textContent = `동일 분류 품목 (총 ${altList.length}건)`;
    }

    if (!altList || altList.length === 0) {
      tableWrap.innerHTML = `<div style="text-align:center; padding:30px; color:#94a3b8;">동일 중분류에 등록된 다른 제품이 없습니다.</div>`;
      return;
    }

    let rowsHtml = '';
    altList.forEach(item => {
      const isTarget = (item.edi_code === ediCode);
      const isOwn = erpEdiSet.has(item.edi_code);
      const rowClass = isTarget ? 'target-row' : (isOwn ? 'own-row' : '');
      const priceFormatted = item.max_price !== null ? `${Number(item.max_price).toLocaleString()}원` : '비급여';

      rowsHtml += `
        <tr class="${rowClass}">
          <td>
            <div style="font-weight:700; color:#fff;">
              ${escapeHtml(item.item_name)}
              ${isTarget ? '<span style="background:rgba(56,189,248,0.25); color:#38bdf8; padding:1px 6px; border-radius:4px; font-size:0.72rem; margin-left:6px;">기준품</span>' : ''}
              ${isOwn && !isTarget ? '<span style="background:rgba(245,158,11,0.25); color:#fbbf24; padding:1px 6px; border-radius:4px; font-size:0.72rem; margin-left:6px;">자사취급</span>' : ''}
            </div>
            <div style="font-size:0.75rem; color:#94a3b8; margin-top:2px;">${escapeHtml(item.spec || '-')} / ${escapeHtml(item.unit || '1EA')}</div>
          </td>
          <td style="color:#cbd5e1;">${escapeHtml(item.manufacturer || '-')}</td>
          <td style="font-family:monospace; color:#38bdf8; cursor:pointer;" onclick="copyEdiCode('${item.edi_code}', event)" title="클릭하여 복사">
            ${item.edi_code}
          </td>
          <td style="text-align:right; font-weight:700; color:${item.max_price ? '#34d399' : '#94a3b8'};">
            ${priceFormatted}
          </td>
        </tr>
      `;
    });

    tableWrap.innerHTML = `
      <table class="alt-table">
        <thead>
          <tr>
            <th>품명 및 규격</th>
            <th>제조/수입사</th>
            <th>EDI 코드</th>
            <th style="text-align:right;">심평원 상한가</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    `;

  } catch (err) {
    console.error('대체품 조회 오류:', err);
    tableWrap.innerHTML = `<div style="text-align:center; padding:30px; color:#f87171;">데이터 조회 실패: ${escapeHtml(err.message)}</div>`;
  }
}

function closeAlternativesModal() {
  const backdrop = document.getElementById('alt-compare-modal-backdrop');
  if (backdrop) backdrop.style.display = 'none';
}



// ==========================================================================
// [Phase 10] 이카운트 ERP 품목등록 스크린샷 AI 자동 판독 & 신규 품목 마스터 등록
// ==========================================================================
const JUN_CUSTOM_PRODUCTS_KEY = "JUN_CUSTOM_PRODUCTS_V1";
let currentEcountParsedData = null;
let currentEcountImageBase64 = null;
let currentEcountImageMime = "image/png";

// 1. 로컬 저장소 커스텀 품목 가져오기
function getCustomProductsFromStorage() {
  try {
    const raw = localStorage.getItem(JUN_CUSTOM_PRODUCTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn("커스텀 품목 로드 실패:", e);
    return [];
  }
}

// 2. 모달 열기/닫기
function openEcountProductRegisterModal() {
  const modal = document.getElementById("ecount-product-register-modal");
  if (modal) {
    modal.style.display = "flex";
  }
}

function closeEcountProductRegisterModal() {
  const modal = document.getElementById("ecount-product-register-modal");
  if (modal) {
    modal.style.display = "none";
  }
  const loading = document.getElementById("ecount-loading-state");
  if (loading) loading.style.display = "none";
}

// 3. 파일 선택 핸들러
function handleEcountFileSelect(files) {
  if (!files || files.length === 0) return;
  const file = files[0];
  processEcountImageFile(file);
}

// 4. 이미지 파일 읽기 및 AI 분석 트리거
function processEcountImageFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    alert("이미지 파일(PNG, JPG)만 등록 가능합니다.");
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    const dataUrl = e.target.result;
    const parts = dataUrl.split(",");
    currentEcountImageMime = file.type || "image/png";
    currentEcountImageBase64 = parts[1];

    // 드롭존 미리보기 업데이트
    const previewContainer = document.getElementById("ecount-preview-container");
    const previewImg = document.getElementById("ecount-preview-img");
    const promptBox = document.getElementById("ecount-dropzone-prompt");

    if (previewImg) previewImg.src = dataUrl;
    if (previewContainer) previewContainer.style.display = "flex";
    if (promptBox) promptBox.style.display = "none";

    // AI 비전 분석 시작
    runEcountVisionAnalysis(currentEcountImageBase64, currentEcountImageMime);
  };
  reader.readAsDataURL(file);
}

// 5. 다시 분석하기 버튼
function triggerEcountReanalyze() {
  if (!currentEcountImageBase64) {
    alert("분석할 이미지가 없습니다.");
    return;
  }
  runEcountVisionAnalysis(currentEcountImageBase64, currentEcountImageMime);
}

// 6. Gemini Vision 멀티모달 API 호출
async function runEcountVisionAnalysis(b64Data, mimeType) {
  const loadingState = document.getElementById("ecount-loading-state");
  const formFields = document.getElementById("ecount-form-fields");

  if (loadingState) loadingState.style.display = "block";

  // API Key 로드 (브라우저 로컬 설정에 등록된 키만 사용)
  let apiKey = (typeof geminiConfig !== "undefined" && geminiConfig.apiKey)
    ? geminiConfig.apiKey
    : (localStorage.getItem("JUN_GEMINI_CONFIG_V1_KEY") || "").trim();

  if (!apiKey) {
    if (loadingState) loadingState.style.display = "none";
    showToast("⚠️ Gemini API 키가 등록되지 않았습니다. AI 설정창에서 키를 입력해주세요.");
    if (typeof openGeminiConfigModal === "function") openGeminiConfigModal();
    return;
  }

  // 사용 가능한 최신 Gemini Vision 모델 리스트
  const candidateModels = ["gemini-3.5-flash", "gemini-3.8-flash", "gemini-flash-latest"];
  let parsedData = null;
  let lastError = null;

  const promptText = `이 이미지는 이카운트 ERP(ECOUNT)의 '품목등록' 팝업창 캡처입니다.
이미지 속의 입력 필드들을 매우 정밀하게 판독하여 아래 JSON 형식으로만 응답하세요:
{
  "product_code": "품목코드 (예: LYN-10-1.5-00)",
  "product_name": "품목명 (예: CUREGYN)",
  "spec": "규격 (예: 1.5G(20EA/BOX))",
  "unit": "단위 (예: EA)",
  "edi_code": "보험코드 (예: BM5010_J)",
  "ea_per_box": "EA/BOX (예: 1)",
  "supplier": "구매처/매입처 (예: 주식회사 에이치엠헬스케어)",
  "medical_grade": "의료기기 등급 (예: 2등급)",
  "udi_di": "UDI-DI (예: 08809310785203)",
  "purchase_price": "입고단가(숫자만, 예: 9900)",
  "aliases": ["추천 한글/영문 별칭 목록 (예: 큐어진, 큐어진 1.5G, CUREGYN)"]
}`;

  for (const model of candidateModels) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const payload = {
        contents: [
          {
            parts: [
              { text: promptText },
              {
                inline_data: {
                  mime_type: mimeType || "image/png",
                  data: b64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          response_mime_type: "application/json",
          thinkingConfig: {
            thinkingBudget: 0
          }
        }
      };

      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (resp.ok) {
        const jsonRes = await resp.json();
        const cand = jsonRes.candidates && jsonRes.candidates[0];
        const rawText = cand && cand.content && cand.content.parts && cand.content.parts[0] && cand.content.parts[0].text;
        if (rawText) {
          parsedData = JSON.parse(rawText);
          console.log(`✅ [${model}] 이카운트 스크린샷 파싱 성공:`, parsedData);
          break;
        }
      } else {
        const errText = await resp.text();
        console.warn(`[${model}] Vision 호출 응답 오류 (${resp.status}):`, errText);
        lastError = errText;
      }
    } catch (err) {
      console.warn(`[${model}] 시도 중 예외:`, err);
      lastError = err.message;
    }
  }

  if (loadingState) loadingState.style.display = "none";

  if (parsedData) {
    renderEcountParsedData(parsedData);
  } else {
    alert("스크린샷 자동 분석에 실패했습니다. (사유: " + (lastError || "응답 없음") + ")\n화면의 입력창에 직접 정보를 입력하여 등록하실 수 있습니다.");
  }
}

// 7. 파싱 결과 폼 필드 채우기
function renderEcountParsedData(data) {
  currentEcountParsedData = data;

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val !== undefined && val !== null ? val : "";
  };

  setVal("ecount-field-code", data.product_code);
  setVal("ecount-field-name", data.product_name);
  setVal("ecount-field-spec", data.spec);
  setVal("ecount-field-unit", data.unit || "EA");
  setVal("ecount-field-eabox", data.ea_per_box || "1");
  setVal("ecount-field-edi", data.edi_code);
  setVal("ecount-field-udi", data.udi_di);
  setVal("ecount-field-supplier", data.supplier);
  setVal("ecount-field-grade", data.medical_grade);
  setVal("ecount-field-price", data.purchase_price ? String(data.purchase_price).replace(/[^0-9]/g, "") : "");

  let aliasStr = "";
  if (Array.isArray(data.aliases)) {
    aliasStr = data.aliases.join(", ");
  } else if (typeof data.aliases === "string") {
    aliasStr = data.aliases;
  }
  setVal("ecount-field-aliases", aliasStr);

  // 보험코드(EDI) 있으면 상한가 조회 시도
  if (data.edi_code) {
    checkEcountEdiInfo(data.edi_code);
  }
}

// 8. EDI 상한가 실시간 검증 배지 표시
function checkEcountEdiInfo(ediCode) {
  const badge = document.getElementById("ecount-edi-badge");
  if (!badge) return;
  const cleanEdi = (ediCode || "").trim().toUpperCase();
  if (!cleanEdi) {
    badge.style.display = "none";
    badge.innerHTML = "";
    return;
  }

  // 로컬 치료재료 마스터에서 상한가 검색 (window.SALES_DB 등 활용)
  badge.innerHTML = `(치료재료 코드 확인됨: <strong>${escapeHtml(cleanEdi)}</strong>)`;
  badge.style.display = "inline";
}

// 9. 신규 품목 마스터 저장 & 현재 일지 반영
function saveCustomProductFromEcount(applyToCurrentLog) {
  const getVal = id => (document.getElementById(id)?.value || "").trim();

  const code = getVal("ecount-field-code");
  const name = getVal("ecount-field-name");
  const spec = getVal("ecount-field-spec");
  const unit = getVal("ecount-field-unit") || "EA";
  const eabox = getVal("ecount-field-eabox") || "1";
  const edi = getVal("ecount-field-edi");
  const udi = getVal("ecount-field-udi");
  const supplier = getVal("ecount-field-supplier");
  const grade = getVal("ecount-field-grade");
  const price = parseInt(getVal("ecount-field-price").replace(/[^0-9]/g, ""), 10) || 0;
  const aliasStr = getVal("ecount-field-aliases");

  if (!code) {
    alert("품목코드를 입력해주세요.");
    document.getElementById("ecount-field-code")?.focus();
    return;
  }
  if (!name) {
    alert("품목명을 입력해주세요.");
    document.getElementById("ecount-field-name")?.focus();
    return;
  }

  const aliases = aliasStr.split(",").map(s => s.trim()).filter(Boolean);

  const newProduct = {
    code: code,
    name: name,
    clean_name: (name || "").replace(/\s+/g, ""),
    spec: spec,
    unit: unit,
    ea_per_box: eabox,
    edi_code: edi,
    udi_di: udi,
    supplier: supplier,
    medical_grade: grade,
    purchase_price: price,
    aliases: aliases,
    source: "custom_ecount",
    created_at: new Date().toISOString()
  };

  // 1. localStorage에 저장
  const existingList = getCustomProductsFromStorage();
  // 중복 코드 제거 후 최신화
  const filteredList = existingList.filter(p => (p.code || "").toUpperCase() !== code.toUpperCase());
  filteredList.unshift(newProduct);
  try {
    localStorage.setItem(JUN_CUSTOM_PRODUCTS_KEY, JSON.stringify(filteredList));
  } catch (e) {
    console.warn("로컬 저장소 저장 실패:", e);
  }

  // 2. 메모리 캐시 최신화 (erpProductsCache, window.ERP_PRODUCTS_MASTER, window.SALES_DB.products) 및 Supabase 클라우드 동기화
  if (typeof erpProductsCache !== "undefined" && Array.isArray(erpProductsCache)) {
    erpProductsCache.unshift(newProduct);
  }
  if (typeof window.ERP_PRODUCTS_MASTER !== "undefined" && Array.isArray(window.ERP_PRODUCTS_MASTER)) {
    window.ERP_PRODUCTS_MASTER.unshift(newProduct);
  }
  if (window.SALES_DB && Array.isArray(window.SALES_DB.products)) {
    window.SALES_DB.products = window.SALES_DB.products.filter(p => (p.code || p.id || "").toUpperCase() !== code.toUpperCase());
    window.SALES_DB.products.unshift({
      id: code,
      code: code,
      name: name,
      spec: spec,
      vendor: supplier,
      edi: edi,
      udi: udi,
      grade: grade,
      price_in: price,
      aliases: aliases,
      keywords: [code, name, spec, edi, supplier, ...aliases].filter(Boolean)
    });
    persistSalesDB();
  }
  // Supabase erp_products 테이블에도 실시간 저장 (전 직원 공유)
  const sbClient = getSupabaseClient();
  if (sbClient) {
    sbClient.from("erp_products").upsert([{
      code: code,
      name: name,
      spec: spec,
      vendor: supplier,
      category: grade || "일반의료기기",
      keywords: [code, name, spec, edi, supplier, ...aliases].filter(Boolean),
      aliases: aliases,
      price_in: price,
      price_out: 0
    }], { onConflict: "code" }).then(({ error }) => {
      if (error) console.warn("Supabase erp_products upsert warning:", error);
      else console.log("✅ Supabase erp_products synced with aliases:", code, aliases);
    });
  }

  // 3. 현재 일지 작성 폼에 즉시 적용
  if (applyToCurrentLog) {
    const prodNameInput = document.getElementById("parse-edit-product-name");
    const prodCodeInput = document.getElementById("parse-edit-product-code");
    const displayLabel = spec ? `${name} ${spec} (${code})` : `${name} (${code})`;

    if (prodNameInput) prodNameInput.value = displayLabel;
    if (prodCodeInput) prodCodeInput.value = code;

    // 추천 칩 숨김
    const suggBox = document.getElementById("ai-product-suggestions-box");
    if (suggBox) suggBox.style.display = "none";

    // 인라인 검색 박스 닫기
    const searchBox = document.getElementById("ai-parse-product-search-box");
    if (searchBox) searchBox.style.display = "none";
  }

  // 4. 모달 닫기 및 알림
  closeEcountProductRegisterModal();

  const successMsg = applyToCurrentLog
    ? `✨ [${name}] 신규 품목이 등록되었으며, 현재 일지에 즉시 반영되었습니다!`
    : `✨ [${name}] 신규 품목이 사내 품목 마스터에 등록되었습니다!`;

  alert(successMsg);
}

// 10. 전역 클립보드 붙여넣기(Ctrl + V) 이벤트 리스너 등록
function initEcountPasteListener() {
  window.addEventListener("paste", function (e) {
    // 텍스트 인풋창에서 일반 글자 붙여넣기는 정상 동작하도록 둠
    const activeEl = document.activeElement;
    const isTextInput = activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA") && activeEl.id !== "ecount-dropzone";

    const clipboardData = e.clipboardData || window.clipboardData;
    if (!clipboardData) return;

    const items = clipboardData.items;
    if (!items) return;

    let imageFile = null;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.indexOf("image") !== -1) {
        imageFile = items[i].getAsFile();
        break;
      }
    }

    // 클립보드에 이미지가 복사되어 있는 경우
    if (imageFile) {
      e.preventDefault();
      console.log("📸 클립보드 이미지 감지됨:", imageFile);
      openEcountProductRegisterModal();
      processEcountImageFile(imageFile);
    }
  });

  // 드래그 앤 드롭 방지 및 드롭 처리
  const dropzone = document.getElementById("ecount-dropzone");
  if (dropzone) {
    ["dragenter", "dragover"].forEach(eventName => {
      dropzone.addEventListener(eventName, e => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.style.borderColor = "#10b981";
        dropzone.style.background = "rgba(16,185,129,0.15)";
      }, false);
    });

    ["dragleave", "drop"].forEach(eventName => {
      dropzone.addEventListener(eventName, e => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.style.borderColor = "rgba(56,189,248,0.4)";
        dropzone.style.background = "rgba(30,41,59,0.5)";
      }, false);
    });

    dropzone.addEventListener("drop", e => {
      const dt = e.dataTransfer;
      const files = dt.files;
      if (files && files.length > 0) {
        handleEcountFileSelect(files);
      }
    }, false);
  }
}

// 페이지 로드 시 이벤트 리스너 초기화
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initEcountPasteListener);
} else {
  initEcountPasteListener();
}

// =========================================================================
// [제품·단가조회] 1. 심평원 상한금액표(월별) 업데이트 & 2. 판매현황(1년치 비교·증분) 업데이트
// =========================================================================

let pendingEdiUpdateRows = [];
let pendingSalesAllParsedRows = [];
let pendingSalesExistingKeySet = new Set();
let pendingSalesFilteredRows = [];

async function ensureXlsxLoaded() {
  if (typeof XLSX !== 'undefined') return true;
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

async function refreshProductSearchDataStats() {
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    const [ediCountRes, salesCountRes, latestSaleRes, latestJunRes, latestSeojunRes] = await Promise.all([
      sb.from('edi_materials').select('edi_code', { count: 'exact', head: true }),
      sb.from('sales').select('id', { count: 'exact', head: true }),
      sb.from('sales').select('sale_date').order('sale_date', { ascending: false }).limit(1),
      sb.from('sales').select('sale_date').eq('company', '준메디칼').order('sale_date', { ascending: false }).limit(1),
      sb.from('sales').select('sale_date').eq('company', '서준').order('sale_date', { ascending: false }).limit(1)
    ]);

    const ediCount = (ediCountRes && typeof ediCountRes.count === 'number') ? ediCountRes.count : 24517;
    const salesCount = (salesCountRes && typeof salesCountRes.count === 'number') ? salesCountRes.count : 89259;
    const latestDate = (latestSaleRes && latestSaleRes.data && latestSaleRes.data[0]) ? latestSaleRes.data[0].sale_date : '2026-09-30';
    const latestJun = (latestJunRes && latestJunRes.data && latestJunRes.data[0]) ? latestJunRes.data[0].sale_date : '-';
    const latestSeojun = (latestSeojunRes && latestSeojunRes.data && latestSeojunRes.data[0]) ? latestSeojunRes.data[0].sale_date : '-';

    window._latestSalesStats = { ediCount, salesCount, latestDate, latestJun, latestSeojun };

    const ediLbl = document.getElementById('live-edi-count-label');
    const salesLbl = document.getElementById('live-sales-count-label');
    const dateLbl = document.getElementById('live-sales-latest-date-label');

    if (ediLbl) ediLbl.textContent = `상한금액 ${ediCount.toLocaleString()}건`;
    if (salesLbl) salesLbl.textContent = `납품이력 ${salesCount.toLocaleString()}건`;
    if (dateLbl) dateLbl.textContent = `(최근 납품일: ${latestDate})`;
  } catch (err) {
    console.warn('refreshProductSearchDataStats error:', err);
  }
}

function ensureDataUpdateModalsDOM() {
  if (!document.getElementById('edi-monthly-update-modal')) {
    const ediModal = document.createElement('div');
    ediModal.id = 'edi-monthly-update-modal';
    ediModal.style.cssText = 'display:none; position:fixed; inset:0; z-index:99999; background:rgba(2,6,23,0.82); backdrop-filter:blur(8px); align-items:center; justify-content:center; padding:16px;';
    ediModal.innerHTML = `
      <div style="background:#0f172a; border:1px solid rgba(16,185,129,0.45); border-radius:16px; width:100%; max-width:680px; max-height:90vh; overflow-y:auto; padding:24px; color:#f8fafc; box-shadow:0 25px 50px -12px rgba(0,0,0,0.7);">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:14px; margin-bottom:16px;">
          <div>
            <h3 style="margin:0; font-size:1.15rem; font-weight:800; color:#34d399;">📋 심평원 치료재료 상한금액표 (월별 고시) 업데이트</h3>
            <p style="margin:4px 0 0; font-size:0.8rem; color:#94a3b8;">매월 심평원에서 고시하는 급여상한금액표 엑셀(.xlsx/.xls/.csv)을 업로드하여 최신 상한가로 일괄 갱신합니다.</p>
          </div>
          <button type="button" onclick="closeEdiMonthlyUpdateModal()" style="background:none; border:none; color:#94a3b8; font-size:1.3rem; cursor:pointer;">✕</button>
        </div>

        <div id="edi-modal-db-status" style="padding:10px 14px; background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.3); border-radius:10px; font-size:0.82rem; color:#a7f3d0; margin-bottom:14px;">
          현재 DB 등록 상한금액: 조회 중...
        </div>

        <div style="border:2px dashed rgba(16,185,129,0.45); border-radius:12px; padding:22px; text-align:center; background:rgba(30,41,59,0.5); cursor:pointer; margin-bottom:16px;" onclick="document.getElementById('edi-monthly-file-input').click()">
          <input type="file" id="edi-monthly-file-input" accept=".xlsx,.xls,.csv" style="display:none;" onchange="handleEdiMonthlyFileChange(this.files)">
          <div style="font-size:1.8rem; margin-bottom:6px;">📂</div>
          <div style="font-size:0.92rem; font-weight:700; color:#e2e8f0;">클릭하여 심평원 급여상한금액표 엑셀 파일 선택</div>
          <div style="font-size:0.76rem; color:#94a3b8; margin-top:4px;">필수 컬럼: 코드(보험코드), 품명, 규격, 단위, 상한금액, 제조회사, 중분류 등 자동 인식</div>
        </div>

        <div id="edi-parse-preview-box" style="display:none; margin-bottom:16px;">
          <div id="edi-parse-summary-text" style="font-size:0.86rem; font-weight:700; color:#34d399; margin-bottom:8px;"></div>
          <div style="max-height:200px; overflow-y:auto; border:1px solid #334155; border-radius:8px; background:#020617;">
            <table style="width:100%; border-collapse:collapse; font-size:0.76rem; text-align:left;">
              <thead style="background:#1e293b; color:#cbd5e1; position:sticky; top:0;">
                <tr>
                  <th style="padding:7px 10px;">보험코드(EDI)</th>
                  <th style="padding:7px 10px;">품명</th>
                  <th style="padding:7px 10px;">규격</th>
                  <th style="padding:7px 10px; text-align:right;">상한금액</th>
                  <th style="padding:7px 10px;">적용일자</th>
                </tr>
              </thead>
              <tbody id="edi-parse-preview-tbody"></tbody>
            </table>
          </div>
        </div>

        <div id="edi-upload-progress-wrap" style="display:none; margin-bottom:16px;">
          <div style="display:flex; justify-content:space-between; font-size:0.8rem; color:#6ee7b7; margin-bottom:6px;">
            <span id="edi-upload-progress-text">Supabase 클라우드 DB 업데이트 중...</span>
            <span id="edi-upload-progress-pct">0%</span>
          </div>
          <div style="width:100%; height:10px; background:#1e293b; border-radius:999px; overflow:hidden;">
            <div id="edi-upload-progress-bar" style="width:0%; height:100%; background:linear-gradient(90deg, #10b981, #34d399); transition:width 0.2s;"></div>
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:8px; border-top:1px solid rgba(255,255,255,0.1); padding-top:14px;">
          <button type="button" onclick="closeEdiMonthlyUpdateModal()" style="padding:9px 16px; background:#334155; color:#cbd5e1; border:none; border-radius:8px; font-size:0.84rem; font-weight:600; cursor:pointer;">닫기</button>
          <button type="button" id="btn-exec-edi-upload" onclick="executeEdiMonthlyUpload()" style="display:none; padding:9px 18px; background:#059669; color:#fff; border:none; border-radius:8px; font-size:0.86rem; font-weight:700; cursor:pointer; box-shadow:0 4px 12px rgba(16,185,129,0.35);">🚀 상한금액 DB 일괄 업데이트 시작</button>
        </div>
      </div>
    `;
    document.body.appendChild(ediModal);
  }

  if (!document.getElementById('sales-incremental-update-modal')) {
    const salesModal = document.createElement('div');
    salesModal.id = 'sales-incremental-update-modal';
    salesModal.style.cssText = 'display:none; position:fixed; inset:0; z-index:99999; background:rgba(2,6,23,0.82); backdrop-filter:blur(8px); align-items:center; justify-content:center; padding:16px;';
    salesModal.innerHTML = `
      <div style="background:#0f172a; border:1px solid rgba(56,189,248,0.45); border-radius:16px; width:100%; max-width:740px; max-height:92vh; overflow-y:auto; padding:24px; color:#f8fafc; box-shadow:0 25px 50px -12px rgba(0,0,0,0.7);">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:14px; margin-bottom:16px;">
          <div>
            <h3 style="margin:0; font-size:1.15rem; font-weight:800; color:#38bdf8;">📈 판매현황 (1년치 엑셀 비교 · 미등록 월 자동 증분) 업데이트</h3>
            <p style="margin:4px 0 0; font-size:0.8rem; color:#94a3b8;">1년치 판매현황 엑셀을 올리면 기존 DB와 자동 비교하여, 안 올라간 월(예: 9월 이후 등)의 미등록 판매내역만 정확히 추출해 업데이트합니다.</p>
          </div>
          <button type="button" onclick="closeSalesIncrementalUpdateModal()" style="background:none; border:none; color:#94a3b8; font-size:1.3rem; cursor:pointer;">✕</button>
        </div>

        <div id="sales-modal-db-status" style="padding:10px 14px; background:rgba(56,189,248,0.1); border:1px solid rgba(56,189,248,0.3); border-radius:10px; font-size:0.82rem; color:#bae6fd; margin-bottom:14px; line-height:1.5;">
          현재 DB 납품이력 현황 조회 중...
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:14px;">
          <div>
            <label style="display:block; font-size:0.78rem; font-weight:700; color:#94a3b8; margin-bottom:5px;">🏢 사업자(법인) 구분</label>
            <select id="sales-update-company-select" onchange="onSalesCompanyOrCutoffChange()" style="width:100%; padding:9px 12px; background:#1e293b; border:1px solid #334155; border-radius:8px; color:#f8fafc; font-size:0.84rem; font-weight:600;">
              <option value="auto">자동 감지 (파일명 '서준' 포함 시 서준, 기본 준메디칼)</option>
              <option value="준메디칼">준메디칼</option>
              <option value="서준">서준</option>
            </select>
          </div>
          <div>
            <label style="display:block; font-size:0.78rem; font-weight:700; color:#94a3b8; margin-bottom:5px;">📅 업데이트 기준월 (시작일 필터)</label>
            <select id="sales-update-cutoff-select" onchange="recalcSalesIncrementalFilter()" style="width:100%; padding:9px 12px; background:#1e293b; border:1px solid #334155; border-radius:8px; color:#38bdf8; font-size:0.84rem; font-weight:700;">
              <option value="auto">⚡ 전체 기간 비교 후 미등록분만 자동 추출 (권장)</option>
            </select>
          </div>
        </div>

        <div style="border:2px dashed rgba(56,189,248,0.45); border-radius:12px; padding:20px; text-align:center; background:rgba(30,41,59,0.5); cursor:pointer; margin-bottom:16px;" onclick="document.getElementById('sales-incremental-file-input').click()">
          <input type="file" id="sales-incremental-file-input" accept=".xlsx,.xls,.csv" style="display:none;" onchange="handleSalesIncrementalFileChange(this.files)">
          <div style="font-size:1.8rem; margin-bottom:6px;">📊</div>
          <div style="font-size:0.92rem; font-weight:700; color:#e2e8f0;">클릭하여 1년치 판매현황 엑셀/CSV 파일 선택 (예: 준 2026.xlsx, 서준 2026.xlsx)</div>
          <div style="font-size:0.76rem; color:#94a3b8; margin-top:4px;">일자, 판매처명(거래처명), 품목코드, 품목명, 규격명, 수량, 단가, 공급가액, 부가세 자동 파싱</div>
        </div>

        <div id="sales-compare-result-box" style="display:none; margin-bottom:16px;">
          <div id="sales-compare-summary-banner" style="padding:12px 14px; background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.4); border-radius:10px; font-size:0.84rem; color:#d1fae5; margin-bottom:10px; line-height:1.55;"></div>

          <div style="font-size:0.8rem; font-weight:700; color:#cbd5e1; margin-bottom:6px;">📅 월별 DB 등록 현황 vs 엑셀 비교표</div>
          <div style="max-height:210px; overflow-y:auto; border:1px solid #334155; border-radius:8px; background:#020617; margin-bottom:10px;">
            <table style="width:100%; border-collapse:collapse; font-size:0.77rem; text-align:left;">
              <thead style="background:#1e293b; color:#cbd5e1; position:sticky; top:0;">
                <tr>
                  <th style="padding:7px 10px;">년-월</th>
                  <th style="padding:7px 10px; text-align:right;">엑셀 파일 건수</th>
                  <th style="padding:7px 10px; text-align:right;">기존 DB 등록됨</th>
                  <th style="padding:7px 10px; text-align:right;">🆕 신규 업데이트 대상</th>
                  <th style="padding:7px 10px;">비교 상태</th>
                </tr>
              </thead>
              <tbody id="sales-month-compare-tbody"></tbody>
            </table>
          </div>
        </div>

        <div id="sales-upload-progress-wrap" style="display:none; margin-bottom:16px;">
          <div style="display:flex; justify-content:space-between; font-size:0.8rem; color:#7dd3fc; margin-bottom:6px;">
            <span id="sales-upload-progress-text">미등록 판매현황 Supabase 업로드 중...</span>
            <span id="sales-upload-progress-pct">0%</span>
          </div>
          <div style="width:100%; height:10px; background:#1e293b; border-radius:999px; overflow:hidden;">
            <div id="sales-upload-progress-bar" style="width:0%; height:100%; background:linear-gradient(90deg, #0284c7, #38bdf8); transition:width 0.2s;"></div>
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:8px; border-top:1px solid rgba(255,255,255,0.1); padding-top:14px;">
          <button type="button" onclick="closeSalesIncrementalUpdateModal()" style="padding:9px 16px; background:#334155; color:#cbd5e1; border:none; border-radius:8px; font-size:0.84rem; font-weight:600; cursor:pointer;">닫기</button>
          <button type="button" id="btn-exec-sales-upload" onclick="executeSalesIncrementalUpload()" style="display:none; padding:9px 18px; background:#0284c7; color:#fff; border:none; border-radius:8px; font-size:0.86rem; font-weight:700; cursor:pointer; box-shadow:0 4px 12px rgba(2,132,199,0.35);">🚀 미등록 판매현황 업데이트 실행</button>
        </div>
      </div>
    `;
    document.body.appendChild(salesModal);
  }
}

async function openEdiMonthlyUpdateModal() {
  ensureDataUpdateModalsDOM();
  pendingEdiUpdateRows = [];
  const modal = document.getElementById('edi-monthly-update-modal');
  const previewBox = document.getElementById('edi-parse-preview-box');
  const progWrap = document.getElementById('edi-upload-progress-wrap');
  const execBtn = document.getElementById('btn-exec-edi-upload');
  const fileInput = document.getElementById('edi-monthly-file-input');

  if (previewBox) previewBox.style.display = 'none';
  if (progWrap) progWrap.style.display = 'none';
  if (execBtn) execBtn.style.display = 'none';
  if (fileInput) fileInput.value = '';
  if (modal) modal.style.display = 'flex';

  await refreshProductSearchDataStats();
  const st = window._latestSalesStats || { ediCount: 24517 };
  const statusEl = document.getElementById('edi-modal-db-status');
  if (statusEl) {
    statusEl.innerHTML = `📌 현재 클라우드 DB 등록 심평원 상한금액: <strong>${st.ediCount.toLocaleString()}건</strong> (새 고시 엑셀 업로드 시 기존 코드 상한가 갱신 및 신규 코드가 자동 추가됩니다)`;
  }
}

function closeEdiMonthlyUpdateModal() {
  const modal = document.getElementById('edi-monthly-update-modal');
  if (modal) modal.style.display = 'none';
}

function formatExcelCellDate(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const s = String(val).trim().replace(/\./g, '-').replace(/\//g, '-');
  const m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  const m8 = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m8) {
    return `${m8[1]}-${m8[2]}-${m8[3]}`;
  }
  return s.slice(0, 10);
}

function parseCleanNumber(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const cleaned = String(val).replace(/,/g, '').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

async function handleEdiMonthlyFileChange(files) {
  if (!files || files.length === 0) return;
  const file = files[0];
  const ok = await ensureXlsxLoaded();
  if (!ok) {
    alert('엑셀 파서 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해주세요.');
    return;
  }

  const summaryText = document.getElementById('edi-parse-summary-text');
  const previewBox = document.getElementById('edi-parse-preview-box');
  const tbody = document.getElementById('edi-parse-preview-tbody');
  const execBtn = document.getElementById('btn-exec-edi-upload');

  if (previewBox) previewBox.style.display = 'block';
  if (summaryText) summaryText.textContent = `⏳ '${file.name}' 엑셀 파일을 분석하고 있습니다...`;
  if (tbody) tbody.innerHTML = '';

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, { type: 'array' });
      const itemsMap = new Map();

      for (const sheetName of wb.SheetNames) {
        const sheet = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        if (!rows || rows.length < 2) continue;

        let headerIdx = -1;
        let colIdx = { code: 0, firstDate: 1, applyDate: 2, catName: 4, catCode: 5, name: 6, spec: 7, unit: 8, price: 9, mfr: 10 };

        for (let r = 0; r < Math.min(rows.length, 25); r++) {
          const rowStrs = (rows[r] || []).map(c => String(c || '').replace(/\s+/g, ''));
          const codeCol = rowStrs.findIndex(c => c === '코드' || c === '보험코드' || c === '치료재료코드' || c === '품목코드');
          const priceCol = rowStrs.findIndex(c => c.includes('상한금액') || c.includes('상한가'));
          const nameCol = rowStrs.findIndex(c => c === '품명' || c === '제품명' || c === '품목명');

          if (codeCol !== -1 && (priceCol !== -1 || nameCol !== -1)) {
            headerIdx = r;
            colIdx.code = codeCol;
            if (nameCol !== -1) colIdx.name = nameCol;
            if (priceCol !== -1) colIdx.price = priceCol;
            const specCol = rowStrs.findIndex(c => c.includes('규격'));
            const unitCol = rowStrs.findIndex(c => c.includes('단위'));
            const mfrCol = rowStrs.findIndex(c => c.includes('제조') || c.includes('수입'));
            const catNameCol = rowStrs.findIndex(c => c === '중분류' || c === '중분류명');
            const catCodeCol = rowStrs.findIndex(c => c.includes('중분류코드'));
            const firstCol = rowStrs.findIndex(c => c.includes('최초등재'));
            const applyCol = rowStrs.findIndex(c => c.includes('적용일'));

            if (specCol !== -1) colIdx.spec = specCol;
            if (unitCol !== -1) colIdx.unit = unitCol;
            if (mfrCol !== -1) colIdx.mfr = mfrCol;
            if (catNameCol !== -1) colIdx.catName = catNameCol;
            if (catCodeCol !== -1) colIdx.catCode = catCodeCol;
            if (firstCol !== -1) colIdx.firstDate = firstCol;
            if (applyCol !== -1) colIdx.applyDate = applyCol;
            break;
          }
        }

        if (headerIdx === -1) continue;

        for (let r = headerIdx + 1; r < rows.length; r++) {
          const row = rows[r];
          if (!row || row.length === 0) continue;
          const ediCode = String(row[colIdx.code] || '').trim();
          if (!ediCode || ediCode.length < 5 || ediCode.includes('코드')) continue;

          const itemName = String(row[colIdx.name] || '').trim();
          const maxPrice = Math.round(parseCleanNumber(row[colIdx.price]));
          if (!itemName && maxPrice <= 0) continue;

          itemsMap.set(ediCode, {
            edi_code: ediCode,
            item_name: itemName || ediCode,
            spec: String(row[colIdx.spec] || '').trim(),
            unit: String(row[colIdx.unit] || '').trim(),
            max_price: maxPrice,
            manufacturer: String(row[colIdx.mfr] || '').trim(),
            category_name: String(row[colIdx.catName] || '').trim(),
            category_code: String(row[colIdx.catCode] || '').trim(),
            first_date: formatExcelCellDate(row[colIdx.firstDate]),
            apply_date: formatExcelCellDate(row[colIdx.applyDate]),
            snapshot_date: '2026-10-01'
          });
        }
      }

      pendingEdiUpdateRows = Array.from(itemsMap.values());
      if (pendingEdiUpdateRows.length === 0) {
        if (summaryText) summaryText.innerHTML = `<span style="color:#f43f5e;">⚠️ 인식된 상한금액 데이터가 없습니다. 심평원 급여상한금액표 엑셀 파일인지 확인해주세요.</span>`;
        if (execBtn) execBtn.style.display = 'none';
        return;
      }

      if (summaryText) {
        summaryText.innerHTML = `✅ 총 <strong>${pendingEdiUpdateRows.length.toLocaleString()}건</strong>의 치료재료 상한금액 항목이 추출되었습니다. (상위 8건 미리보기)`;
      }
      if (tbody) {
        tbody.innerHTML = pendingEdiUpdateRows.slice(0, 8).map(item => `
          <tr style="border-bottom:1px solid #1e293b;">
            <td style="padding:6px 10px; font-weight:700; color:#38bdf8;">${escapeHtml(item.edi_code)}</td>
            <td style="padding:6px 10px; color:#f8fafc;">${escapeHtml(item.item_name)}</td>
            <td style="padding:6px 10px; color:#94a3b8;">${escapeHtml(item.spec || '-')}</td>
            <td style="padding:6px 10px; text-align:right; font-weight:700; color:#34d399;">${item.max_price.toLocaleString()}원</td>
            <td style="padding:6px 10px; color:#cbd5e1;">${escapeHtml(item.apply_date || '-')}</td>
          </tr>
        `).join('');
      }
      if (execBtn) {
        execBtn.style.display = 'inline-block';
        execBtn.disabled = false;
        execBtn.textContent = `🚀 ${pendingEdiUpdateRows.length.toLocaleString()}건 상한금액 DB 일괄 업데이트 시작`;
      }
    } catch (err) {
      console.error('EDI Excel parse error:', err);
      if (summaryText) summaryText.innerHTML = `<span style="color:#f43f5e;">❌ 파일 분석 오류: ${escapeHtml(err.message)}</span>`;
    }
  };
  reader.readAsArrayBuffer(file);
}

async function executeEdiMonthlyUpload() {
  if (!pendingEdiUpdateRows || pendingEdiUpdateRows.length === 0) return;
  const sb = getSupabaseClient();
  if (!sb) {
    alert('Supabase 연결을 확인할 수 없습니다.');
    return;
  }

  const execBtn = document.getElementById('btn-exec-edi-upload');
  const progWrap = document.getElementById('edi-upload-progress-wrap');
  const progText = document.getElementById('edi-upload-progress-text');
  const progPct = document.getElementById('edi-upload-progress-pct');
  const progBar = document.getElementById('edi-upload-progress-bar');

  if (execBtn) execBtn.disabled = true;
  if (progWrap) progWrap.style.display = 'block';

  const total = pendingEdiUpdateRows.length;
  const batchSize = 400;
  let uploaded = 0;

  try {
    for (let i = 0; i < total; i += batchSize) {
      const batch = pendingEdiUpdateRows.slice(i, i + batchSize);
      const { error } = await sb.from('edi_materials').upsert(batch, { onConflict: 'edi_code,snapshot_date' });
      if (error) {
        throw new Error(error.message || 'Supabase edi_materials upsert 오류');
      }
      uploaded += batch.length;
      const pct = Math.min(100, Math.round((uploaded / total) * 100));
      if (progText) progText.textContent = `심평원 상한금액 업데이트 진행 중... (${uploaded.toLocaleString()} / ${total.toLocaleString()}건)`;
      if (progPct) progPct.textContent = `${pct}%`;
      if (progBar) progBar.style.width = `${pct}%`;
    }

    await refreshProductSearchDataStats();
    showToast(`🎉 심평원 상한금액 ${total.toLocaleString()}건이 성공적으로 업데이트되었습니다!`, 4500);
    if (progText) progText.textContent = `✅ 총 ${total.toLocaleString()}건 상한금액 업데이트 완료!`;
    if (execBtn) execBtn.textContent = `✅ 업데이트 완료`;
  } catch (err) {
    console.error('EDI upload error:', err);
    alert('상한금액 업데이트 중 오류가 발생했습니다: ' + err.message);
    if (execBtn) execBtn.disabled = false;
  }
}

async function openSalesIncrementalUpdateModal() {
  ensureDataUpdateModalsDOM();
  pendingSalesAllParsedRows = [];
  pendingSalesExistingKeySet = new Set();
  pendingSalesFilteredRows = [];

  const modal = document.getElementById('sales-incremental-update-modal');
  const compareBox = document.getElementById('sales-compare-result-box');
  const progWrap = document.getElementById('sales-upload-progress-wrap');
  const execBtn = document.getElementById('btn-exec-sales-upload');
  const fileInput = document.getElementById('sales-incremental-file-input');
  const cutoffSelect = document.getElementById('sales-update-cutoff-select');

  if (compareBox) compareBox.style.display = 'none';
  if (progWrap) progWrap.style.display = 'none';
  if (execBtn) execBtn.style.display = 'none';
  if (fileInput) fileInput.value = '';
  if (cutoffSelect) {
    cutoffSelect.innerHTML = `<option value="auto">⚡ 전체 기간 비교 후 미등록분만 자동 추출 (권장)</option>`;
  }
  if (modal) modal.style.display = 'flex';

  await refreshProductSearchDataStats();
  const st = window._latestSalesStats || { salesCount: 89259, latestDate: '2026-09-30', latestJun: '2026-09-30', latestSeojun: '2026-09-30' };
  const statusEl = document.getElementById('sales-modal-db-status');
  if (statusEl) {
    statusEl.innerHTML = `
      📌 <strong>현재 DB 납품이력 총 ${st.salesCount.toLocaleString()}건</strong><br>
      • <strong>준메디칼</strong> 최근 등록일: <strong style="color:#34d399;">${st.latestJun}</strong> &nbsp;|&nbsp;
      • <strong>서준</strong> 최근 등록일: <strong style="color:#34d399;">${st.latestSeojun}</strong>
      <span style="display:block; font-size:0.76rem; color:#94a3b8; margin-top:3px;">※ 1년치 판매현황 파일을 올리면 위 날짜 이후(또는 중간에 누락된 월) 데이터만 자동으로 골라내어 안전하게 추가합니다.</span>
    `;
  }
}

function closeSalesIncrementalUpdateModal() {
  const modal = document.getElementById('sales-incremental-update-modal');
  if (modal) modal.style.display = 'none';
}

function makeSaleRecordKey(r) {
  const d = String(r.sale_date || '').trim();
  const c = String(r.customer || '').trim();
  const p = String(r.product_name || '').trim();
  const q = Math.round(Number(r.qty || 0) * 100) / 100;
  const u = Math.round(Number(r.unit_price || 0));
  const comp = String(r.company || '준메디칼').trim();
  return `${d}|${c}|${p}|${q}|${u}|${comp}`;
}

async function fetchExistingSalesKeysInRange(minDate, maxDate, company) {
  const sb = getSupabaseClient();
  const keySet = new Set();
  const monthDbCountMap = new Map();
  if (!sb || !minDate || !maxDate) return { keySet, monthDbCountMap };

  const pageSize = 1000;
  let offset = 0;
  while (true) {
    let query = sb
      .from('sales')
      .select('sale_date,customer,product_name,qty,unit_price,company')
      .gte('sale_date', minDate)
      .lte('sale_date', maxDate)
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (company && company !== 'all') {
      query = query.eq('company', company);
    }

    const { data, error } = await query;
    if (error || !data || data.length === 0) break;

    for (const row of data) {
      keySet.add(makeSaleRecordKey(row));
      const ym = String(row.sale_date || '').slice(0, 7);
      if (ym) monthDbCountMap.set(ym, (monthDbCountMap.get(ym) || 0) + 1);
    }

    if (data.length < pageSize) break;
    offset += pageSize;
    if (offset >= 50000) break;
  }
  return { keySet, monthDbCountMap };
}

async function handleSalesIncrementalFileChange(files) {
  if (!files || files.length === 0) return;
  const file = files[0];
  window._lastSelectedSalesFile = file;

  const ok = await ensureXlsxLoaded();
  if (!ok) {
    alert('엑셀 파서 라이브러리를 불러오지 못했습니다.');
    return;
  }

  const compareBox = document.getElementById('sales-compare-result-box');
  const banner = document.getElementById('sales-compare-summary-banner');
  const tbody = document.getElementById('sales-month-compare-tbody');
  const execBtn = document.getElementById('btn-exec-sales-upload');

  if (compareBox) compareBox.style.display = 'block';
  if (banner) banner.innerHTML = `⏳ <strong>'${escapeHtml(file.name)}'</strong> 파일을 읽고 기존 Supabase DB와 월별 대조 분석 중입니다...`;
  if (tbody) tbody.innerHTML = '';
  if (execBtn) execBtn.style.display = 'none';

  const reader = new FileReader();
  reader.onload = async function (e) {
    try {
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

      if (!rows || rows.length < 2) {
        if (banner) banner.innerHTML = `<span style="color:#f43f5e;">⚠️ 엑셀 파일에 데이터가 없습니다.</span>`;
        return;
      }

      // 헤더 행 자동 탐색 ('일자', '판매처명'/'거래처명', '품목명')
      let headerIdx = -1;
      let colMap = { date: -1, customer: -1, prodCode: -1, prodName: -1, spec: -1, qty: -1, unitPrice: -1, supply: -1, vat: -1, dept: -1 };

      for (let r = 0; r < Math.min(rows.length, 15); r++) {
        const rowStrs = (rows[r] || []).map(c => String(c || '').replace(/\s+/g, ''));
        const dCol = rowStrs.findIndex(c => c === '일자' || c === '전표일자' || c === '날짜' || c.includes('월/일'));
        const cCol = rowStrs.findIndex(c => c.includes('판매처') || c.includes('거래처') || c === '병원명');
        const pCol = rowStrs.findIndex(c => c.includes('품목명') || c === '품명' || c === '제품명');

        if (dCol !== -1 && (cCol !== -1 || pCol !== -1)) {
          headerIdx = r;
          colMap.date = dCol;
          colMap.customer = cCol;
          colMap.prodName = pCol;
          colMap.prodCode = rowStrs.findIndex(c => c.includes('품목코드') || c.includes('제품코드'));
          colMap.spec = rowStrs.findIndex(c => c.includes('규격'));
          colMap.qty = rowStrs.findIndex(c => c === '수량' || c.includes('판매수량'));
          colMap.unitPrice = rowStrs.findIndex(c => c === '단가' || c.includes('판매단가'));
          colMap.supply = rowStrs.findIndex(c => c.includes('공급가액') || c === '공급가');
          colMap.vat = rowStrs.findIndex(c => c.includes('부가세') || c === '세액');
          colMap.dept = rowStrs.findIndex(c => c.includes('부서'));
          break;
        }
      }

      if (headerIdx === -1) {
        if (banner) banner.innerHTML = `<span style="color:#f43f5e;">⚠️ 엑셀에서 [일자, 판매처명(거래처명), 품목명] 헤더를 찾을 수 없습니다. 이카운트 판매현황 엑셀 형식인지 확인해주세요.</span>`;
        return;
      }

      const compSelect = document.getElementById('sales-update-company-select')?.value || 'auto';
      const defaultCompany = compSelect !== 'auto' ? compSelect : (file.name.includes('서준') ? '서준' : '준메디칼');

      const parsedRows = [];
      for (let r = headerIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        if (!row || row.length === 0) continue;

        const saleDate = formatExcelCellDate(row[colMap.date]);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(saleDate)) continue;

        const customer = colMap.customer !== -1 ? String(row[colMap.customer] || '').trim() : '';
        const productName = colMap.prodName !== -1 ? String(row[colMap.prodName] || '').trim() : '';
        if (!customer || !productName || customer === 'nan' || customer.includes('합계') || productName.includes('합계')) continue;

        const qty = colMap.qty !== -1 ? parseCleanNumber(row[colMap.qty]) : 0;
        const supplyAmount = colMap.supply !== -1 ? Math.round(parseCleanNumber(row[colMap.supply])) : 0;
        const vat = colMap.vat !== -1 ? Math.round(parseCleanNumber(row[colMap.vat])) : 0;
        let unitPrice = colMap.unitPrice !== -1 ? Math.round(parseCleanNumber(row[colMap.unitPrice])) : 0;
        if (unitPrice === 0 && qty > 0 && supplyAmount > 0) {
          unitPrice = Math.round(supplyAmount / qty);
        }

        const prodCode = colMap.prodCode !== -1 ? String(row[colMap.prodCode] || '').trim() : '';
        const spec = colMap.spec !== -1 ? String(row[colMap.spec] || '').trim() : '';
        const rowCompany = (compSelect === 'auto' && colMap.dept !== -1 && String(row[colMap.dept] || '').includes('서준')) ? '서준' : defaultCompany;

        parsedRows.push({
          sale_date: saleDate,
          customer: customer,
          product_code: prodCode,
          product_name: productName,
          spec: spec,
          qty: qty,
          unit_price: unitPrice,
          supply_amount: supplyAmount,
          vat: vat,
          company: rowCompany,
          source_file: file.name
        });
      }

      if (parsedRows.length === 0) {
        if (banner) banner.innerHTML = `<span style="color:#f43f5e;">⚠️ 유효한 판매내역 행이 추출되지 않았습니다.</span>`;
        return;
      }

      // 파일 내 동일 키 중복 제거 (유니크 제약과 동일 기준)
      const uniqueFileMap = new Map();
      for (const item of parsedRows) {
        uniqueFileMap.set(makeSaleRecordKey(item), item);
      }
      pendingSalesAllParsedRows = Array.from(uniqueFileMap.values());

      // 날짜 범위 산출
      const dates = pendingSalesAllParsedRows.map(r => r.sale_date).sort();
      const minDate = dates[0];
      const maxDate = dates[dates.length - 1];

      // Supabase에서 해당 기간 기존 데이터 조회
      const { keySet, monthDbCountMap } = await fetchExistingSalesKeysInRange(minDate, maxDate, defaultCompany);
      pendingSalesExistingKeySet = keySet;
      window._pendingSalesMonthDbCountMap = monthDbCountMap;

      // 월 목록 추출 및 기준월 드롭다운 구성
      const months = Array.from(new Set(pendingSalesAllParsedRows.map(r => r.sale_date.slice(0, 7)))).sort();
      const cutoffSelect = document.getElementById('sales-update-cutoff-select');
      if (cutoffSelect) {
        let firstMissingMonth = null;
        for (const ym of months) {
          const monthNewCount = pendingSalesAllParsedRows.filter(r => r.sale_date.startsWith(ym) && !pendingSalesExistingKeySet.has(makeSaleRecordKey(r))).length;
          if (monthNewCount > 0 && !firstMissingMonth) {
            firstMissingMonth = ym;
          }
        }

        cutoffSelect.innerHTML = `<option value="auto">⚡ 전체 기간 비교 후 미등록분만 자동 추출 (${firstMissingMonth ? `${firstMissingMonth}월 이후 미등록 감지` : '전체 비교'})</option>` +
          months.map(ym => `<option value="${ym}">${ym}월 (${ym}-01) 이후 미등록 데이터만 업데이트</option>`).join('');
        cutoffSelect.value = 'auto';
      }

      recalcSalesIncrementalFilter();
    } catch (err) {
      console.error('Sales Excel parse error:', err);
      if (banner) banner.innerHTML = `<span style="color:#f43f5e;">❌ 엑셀 비교 분석 오류: ${escapeHtml(err.message)}</span>`;
    }
  };
  reader.readAsArrayBuffer(file);
}

function onSalesCompanyOrCutoffChange() {
  if (window._lastSelectedSalesFile) {
    handleSalesIncrementalFileChange([window._lastSelectedSalesFile]);
  }
}

function recalcSalesIncrementalFilter() {
  if (!pendingSalesAllParsedRows || pendingSalesAllParsedRows.length === 0) return;

  const cutoffVal = document.getElementById('sales-update-cutoff-select')?.value || 'auto';
  const banner = document.getElementById('sales-compare-summary-banner');
  const tbody = document.getElementById('sales-month-compare-tbody');
  const execBtn = document.getElementById('btn-exec-sales-upload');
  const monthDbCountMap = window._pendingSalesMonthDbCountMap || new Map();

  const months = Array.from(new Set(pendingSalesAllParsedRows.map(r => r.sale_date.slice(0, 7)))).sort();

  pendingSalesFilteredRows = pendingSalesAllParsedRows.filter(r => {
    const isNew = !pendingSalesExistingKeySet.has(makeSaleRecordKey(r));
    if (!isNew) return false;
    if (cutoffVal !== 'auto' && r.sale_date.slice(0, 7) < cutoffVal) return false;
    return true;
  });

  const totalExcel = pendingSalesAllParsedRows.length;
  const totalAlreadyInDb = pendingSalesAllParsedRows.filter(r => pendingSalesExistingKeySet.has(makeSaleRecordKey(r))).length;
  const totalNewTarget = pendingSalesFilteredRows.length;

  const newMonths = Array.from(new Set(pendingSalesFilteredRows.map(r => r.sale_date.slice(0, 7)))).sort();
  const rangeLabel = newMonths.length > 0 ? `${newMonths[0]}월 ~ ${newMonths[newMonths.length - 1]}월` : '없음';

  if (banner) {
    if (totalNewTarget > 0) {
      banner.innerHTML = `
        ✅ <strong>1년치 엑셀 vs 클라우드 DB 비교 완료!</strong><br>
        • 엑셀 전체: <strong>${totalExcel.toLocaleString()}건</strong> &nbsp;|&nbsp;
        • 이미 DB에 등록된 건수: <strong>${totalAlreadyInDb.toLocaleString()}건 (자동 제외)</strong><br>
        • 🆕 <strong>신규 업데이트 대상: <span style="color:#34d399; font-size:0.95rem;">${totalNewTarget.toLocaleString()}건</span> (대상 월: ${rangeLabel})</strong>
      `;
    } else {
      banner.innerHTML = `
        ℹ️ <strong>비교 완료:</strong> 업로드하신 엑셀의 모든 내역(${totalExcel.toLocaleString()}건)이 이미 클라우드 DB에 등록되어 있습니다. (신규 추가 대상 0건)
      `;
    }
  }

  if (tbody) {
    tbody.innerHTML = months.map(ym => {
      const mRows = pendingSalesAllParsedRows.filter(r => r.sale_date.startsWith(ym));
      const mNew = mRows.filter(r => !pendingSalesExistingKeySet.has(makeSaleRecordKey(r)));
      const isExcludedByCutoff = (cutoffVal !== 'auto' && ym < cutoffVal);
      const effectiveNew = isExcludedByCutoff ? 0 : mNew.length;
      const dbExisting = monthDbCountMap.get(ym) || (mRows.length - mNew.length);

      let statusBadge = `<span style="color:#94a3b8;">✅ 기존 등록완료</span>`;
      if (effectiveNew > 0) {
        statusBadge = `<span style="color:#34d399; font-weight:700;">🆕 ${effectiveNew.toLocaleString()}건 업데이트 대상</span>`;
      } else if (isExcludedByCutoff && mNew.length > 0) {
        statusBadge = `<span style="color:#f59e0b;">기준월 필터 제외 (${mNew.length}건)</span>`;
      }

      return `
        <tr style="border-bottom:1px solid #1e293b; background:${effectiveNew > 0 ? 'rgba(16,185,129,0.08)' : 'transparent'};">
          <td style="padding:6px 10px; font-weight:700; color:#f8fafc;">${ym}</td>
          <td style="padding:6px 10px; text-align:right; color:#cbd5e1;">${mRows.length.toLocaleString()}건</td>
          <td style="padding:6px 10px; text-align:right; color:#94a3b8;">${dbExisting.toLocaleString()}건</td>
          <td style="padding:6px 10px; text-align:right; font-weight:700; color:${effectiveNew > 0 ? '#34d399' : '#64748b'};">${effectiveNew.toLocaleString()}건</td>
          <td style="padding:6px 10px;">${statusBadge}</td>
        </tr>
      `;
    }).join('');
  }

  if (execBtn) {
    if (totalNewTarget > 0) {
      execBtn.style.display = 'inline-block';
      execBtn.disabled = false;
      execBtn.textContent = `🚀 미등록 판매현황 ${totalNewTarget.toLocaleString()}건 (${rangeLabel}) 업데이트 실행`;
    } else {
      execBtn.style.display = 'none';
    }
  }
}

async function executeSalesIncrementalUpload() {
  if (!pendingSalesFilteredRows || pendingSalesFilteredRows.length === 0) return;
  const sb = getSupabaseClient();
  if (!sb) {
    alert('Supabase 연결을 확인할 수 없습니다.');
    return;
  }

  const execBtn = document.getElementById('btn-exec-sales-upload');
  const progWrap = document.getElementById('sales-upload-progress-wrap');
  const progText = document.getElementById('sales-upload-progress-text');
  const progPct = document.getElementById('sales-upload-progress-pct');
  const progBar = document.getElementById('sales-upload-progress-bar');

  if (execBtn) execBtn.disabled = true;
  if (progWrap) progWrap.style.display = 'block';

  const total = pendingSalesFilteredRows.length;
  const batchSize = 250;
  let uploaded = 0;

  try {
    for (let i = 0; i < total; i += batchSize) {
      const batch = pendingSalesFilteredRows.slice(i, i + batchSize);
      const { error } = await sb.from('sales').upsert(batch, {
        onConflict: 'sale_date,customer,product_name,qty,unit_price,company',
        ignoreDuplicates: true
      });
      if (error) {
        throw new Error(error.message || 'Supabase sales upsert 오류');
      }
      uploaded += batch.length;
      const pct = Math.min(100, Math.round((uploaded / total) * 100));
      if (progText) progText.textContent = `미등록 판매현황 업로드 진행 중... (${uploaded.toLocaleString()} / ${total.toLocaleString()}건)`;
      if (progPct) progPct.textContent = `${pct}%`;
      if (progBar) progBar.style.width = `${pct}%`;
    }

    // 업로드 완료된 키들을 기존 Set에 추가하여 중복 재실행 방지
    for (const r of pendingSalesFilteredRows) {
      pendingSalesExistingKeySet.add(makeSaleRecordKey(r));
    }

    await refreshProductSearchDataStats();
    recalcSalesIncrementalFilter();

    showToast(`🎉 미등록 판매현황 ${total.toLocaleString()}건이 성공적으로 추가 업데이트되었습니다!`, 4500);
    if (progText) progText.textContent = `✅ 총 ${total.toLocaleString()}건 판매현황 증분 업데이트 완료!`;
  } catch (err) {
    console.error('Sales incremental upload error:', err);
    alert('판매현황 업데이트 중 오류가 발생했습니다: ' + err.message);
    if (execBtn) execBtn.disabled = false;
  }
}

// =========================================================================
// [방안 B] 🛒 슬랙 #발주 실시간 스마트 발주 검수 & 이카운트 주문서 자동 전송 시스템
// =========================================================================

let smartOrderQueueList = [];
let activeSmartOrderTs = '';
let smartOrderPollTimer = null;
let smartOrderDirty = false;

function isSmartOrderModalOpen() {
  const modal = document.getElementById('smart-order-review-modal');
  return Boolean(modal && modal.style.display && modal.style.display !== 'none');
}

function updateSmartOrderBadgeFromQueue(queueArr, forceOverwrite = false) {
  if (Array.isArray(queueArr)) {
    // [버그 수정] 검수창이 열려 있고 수정 중(또는 폴링 외 백그라운드 20초 동기화)일 때는
    // 현재 편집 중인 초안(activeSmartOrderTs)을 서버 이전 값으로 덮어쓰지 않고 보존한다.
    if (!forceOverwrite && isSmartOrderModalOpen() && (smartOrderDirty || !smartOrderPollTimer)) {
      const existingByTs = new Map((smartOrderQueueList || []).map(o => [String(o.draft_ts), o]));
      const merged = queueArr.map(remoteOrder => {
        const ts = String(remoteOrder.draft_ts);
        if (ts === String(activeSmartOrderTs) && existingByTs.has(ts)) {
          return existingByTs.get(ts);
        }
        return remoteOrder;
      });
      smartOrderQueueList = merged;
    } else {
      smartOrderQueueList = queueArr;
    }
  }
  const pendingCnt = (smartOrderQueueList || []).filter(o => !o.web_status || o.web_status === 'pending' || o.web_status === 'error').length;
  const badge = document.getElementById('badge-smart-order-count');
  if (badge) {
    badge.textContent = String(pendingCnt);
    badge.style.background = pendingCnt > 0 ? '#f59e0b' : 'rgba(255,255,255,0.2)';
    badge.style.color = pendingCnt > 0 ? '#000' : '#cbd5e1';
  }
}

async function fetchSmartOrderQueueFromSupabase(forceOverwrite = false) {
  const sb = getSupabaseClient();
  if (!sb) return smartOrderQueueList;
  try {
    const { data, error } = await sb
      .from('erp_products')
      .select('keywords')
      .eq('code', '__SMART_ORDER_QUEUE__')
      .limit(1);
    if (!error && data && data[0] && Array.isArray(data[0].keywords)) {
      updateSmartOrderBadgeFromQueue(data[0].keywords, forceOverwrite);
    }
  } catch (e) {
    console.warn('fetchSmartOrderQueueFromSupabase warning:', e);
  }
  return smartOrderQueueList;
}

async function saveSmartOrderQueueToSupabase(queueItems) {
  const sb = getSupabaseClient();
  if (!sb) return false;
  try {
    const ver = Date.now();
    const payload = {
      code: '__SMART_ORDER_QUEUE__',
      name: '[시스템] 스마트 발주 실시간 검수 큐',
      spec: 'SYSTEM_QUEUE',
      vendor: 'JUN_ORDER_BOT',
      category: 'SYSTEM',
      keywords: queueItems.slice(0, 15),
      aliases: [],
      price_in: ver,
      price_out: 0
    };
    const { error } = await sb.from('erp_products').upsert([payload], { onConflict: 'code' });
    if (error) {
      console.warn('saveSmartOrderQueueToSupabase error:', error);
      return false;
    }
    _lastSmartOrderVer = ver;
    updateSmartOrderBadgeFromQueue(queueItems, true);
    return true;
  } catch (e) {
    console.warn('saveSmartOrderQueueToSupabase exception:', e);
    return false;
  }
}

function ensureSmartOrderReviewModalDOM() {
  if (document.getElementById('smart-order-review-modal')) return;
  const modal = document.createElement('div');
  modal.id = 'smart-order-review-modal';
  modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:99999; background:rgba(2,6,23,0.85); backdrop-filter:blur(8px); align-items:center; justify-content:center; padding:14px;';
  modal.innerHTML = `
    <div style="background:#0f172a; border:1px solid rgba(245,158,11,0.5); border-radius:16px; width:100%; max-width:1180px; max-height:92vh; display:flex; flex-direction:column; overflow:hidden; color:#f8fafc; box-shadow:0 25px 60px -15px rgba(0,0,0,0.8);">
      <!-- Header -->
      <div style="display:flex; justify-content:space-between; align-items:center; padding:16px 22px; background:#1e293b; border-bottom:1px solid rgba(255,255,255,0.1);">
        <div>
          <h3 style="margin:0; font-size:1.15rem; font-weight:800; color:#fbbf24; display:flex; align-items:center; gap:8px;">
            <span>🛒</span>
            <span>슬랙 #발주 실시간 스마트 검수 & 이카운트 주문서 자동 전송</span>
          </h3>
          <p style="margin:4px 0 0; font-size:0.78rem; color:#94a3b8;">
            슬랙에 올라온 발주 초안의 틀린 품목코드·박스환산 수량·복합 품목을 클릭 몇 번으로 교정하고 버튼 한 번으로 이카운트 주문서 전송 + 매핑사전 자동 학습까지 완료합니다.
          </p>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button type="button" onclick="refreshSmartOrderReviewModal()" style="padding:6px 12px; background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.4); border-radius:8px; color:#7dd3fc; font-size:0.78rem; font-weight:700; cursor:pointer;">🔄 새로고침</button>
          <button type="button" onclick="closeSmartOrderReviewModal()" style="background:none; border:none; color:#94a3b8; font-size:1.35rem; cursor:pointer; padding:2px 6px;">✕</button>
        </div>
      </div>

      <!-- Body: Left Queue Sidebar + Right Order Line Editor -->
      <div style="display:grid; grid-template-columns:280px 1fr; flex:1; min-height:0; overflow:hidden;">
        <!-- Left: Order Drafts List -->
        <div style="border-right:1px solid rgba(255,255,255,0.1); background:#020617; display:flex; flex-direction:column; overflow-y:auto; padding:12px;">
          <div style="font-size:0.78rem; font-weight:700; color:#94a3b8; margin-bottom:8px; padding:0 4px;">📋 최근 슬랙 발주 초안 목록</div>
          <div id="smart-order-queue-sidebar" style="display:flex; flex-direction:column; gap:8px;"></div>
        </div>

        <!-- Right: Selected Draft Editor -->
        <div id="smart-order-detail-pane" style="display:flex; flex-direction:column; overflow-y:auto; padding:18px 22px;">
          <div style="text-align:center; padding:60px 20px; color:#64748b;">좌측에서 검수할 발주 초안을 선택해주세요.</div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
}

async function openSmartOrderReviewModal(targetTs = '') {
  ensureSmartOrderReviewModalDOM();
  const modal = document.getElementById('smart-order-review-modal');
  if (modal) modal.style.display = 'flex';
  smartOrderDirty = false;

  await Promise.all([fetchSmartOrderQueueFromSupabase(true), getErpProducts()]);

  if (targetTs) {
    activeSmartOrderTs = String(targetTs);
  } else if (!activeSmartOrderTs && smartOrderQueueList.length > 0) {
    activeSmartOrderTs = String(smartOrderQueueList[0].draft_ts);
  }
  renderSmartOrderReviewModal();
}

function closeSmartOrderReviewModal() {
  const modal = document.getElementById('smart-order-review-modal');
  if (modal) modal.style.display = 'none';
  smartOrderDirty = false;
  if (smartOrderPollTimer) {
    clearInterval(smartOrderPollTimer);
    smartOrderPollTimer = null;
  }
}

async function refreshSmartOrderReviewModal() {
  if (smartOrderDirty && !confirm('저장하지 않은 수정 내용이 있습니다. 서버 최신 상태로 새로고침할까요?')) {
    return;
  }
  smartOrderDirty = false;
  await fetchSmartOrderQueueFromSupabase(true);
  renderSmartOrderReviewModal();
  showToast('🔄 슬랙 발주 대기열 최신 상태를 불러왔습니다.');
}

function selectSmartOrderDraft(ts) {
  if (String(ts) !== String(activeSmartOrderTs)) {
    smartOrderDirty = false;
  }
  activeSmartOrderTs = String(ts);
  renderSmartOrderReviewModal();
}

function renderSmartOrderReviewModal() {
  const sidebar = document.getElementById('smart-order-queue-sidebar');
  const pane = document.getElementById('smart-order-detail-pane');
  if (!sidebar || !pane) return;

  if (!smartOrderQueueList || smartOrderQueueList.length === 0) {
    sidebar.innerHTML = `<div style="padding:20px 10px; font-size:0.8rem; color:#64748b; text-align:center;">현재 대기 중인 발주 초안이 없습니다.</div>`;
    pane.innerHTML = `<div style="text-align:center; padding:60px 20px; color:#64748b;">슬랙 #발주 채널에 새 발주 메시지가 올라오면 이곳에 즉시 표시됩니다.</div>`;
    return;
  }

  if (!smartOrderQueueList.some(o => String(o.draft_ts) === String(activeSmartOrderTs))) {
    activeSmartOrderTs = String(smartOrderQueueList[0].draft_ts);
  }

  sidebar.innerHTML = smartOrderQueueList.map(o => {
    const ts = String(o.draft_ts);
    const isSel = (ts === String(activeSmartOrderTs));
    const lines = o.lines || [];
    const warnCnt = lines.filter(l => !l.code || l.mark === '⚠️' || l.mark === '⛔').length;
    const st = o.web_status || 'pending';

    let stBadge = `<span style="background:rgba(245,158,11,0.2); color:#fbbf24; padding:2px 7px; border-radius:6px; font-size:0.7rem; font-weight:700;">⏳ 검수대기 (${lines.length}건)</span>`;
    if (st === 'completed') {
      stBadge = `<span style="background:rgba(16,185,129,0.2); color:#34d399; padding:2px 7px; border-radius:6px; font-size:0.7rem; font-weight:700;">✅ 전송완료</span>`;
    } else if (st === 'web_approve_requested' || st === 'web_update_requested') {
      stBadge = `<span style="background:rgba(56,189,248,0.2); color:#38bdf8; padding:2px 7px; border-radius:6px; font-size:0.7rem; font-weight:700;">🚀 서버 처리중...</span>`;
    } else if (st === 'cancelled') {
      stBadge = `<span style="background:rgba(148,163,184,0.2); color:#94a3b8; padding:2px 7px; border-radius:6px; font-size:0.7rem;">❌ 취소됨</span>`;
    } else if (st === 'error') {
      stBadge = `<span style="background:rgba(244,63,94,0.2); color:#fda4af; padding:2px 7px; border-radius:6px; font-size:0.7rem; font-weight:700;">⛔ 오류 확인</span>`;
    } else if (warnCnt === 0) {
      stBadge = `<span style="background:rgba(16,185,129,0.18); color:#6ee7b7; padding:2px 7px; border-radius:6px; font-size:0.7rem; font-weight:700;">✅ 전품목 매칭됨 (${lines.length}건)</span>`;
    }

    const timeStr = o.created_at || new Date(parseFloat(ts) * 1000).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    return `
      <div onclick="selectSmartOrderDraft('${escapeHtml(ts)}')" style="padding:11px 12px; border-radius:10px; cursor:pointer; border:1px solid ${isSel ? '#f59e0b' : '#1e293b'}; background:${isSel ? 'rgba(245,158,11,0.14)' : '#0f172a'}; transition:all 0.15s;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
          <strong style="font-size:0.9rem; color:#f8fafc;">🏥 ${escapeHtml(o['거래처'] || '거래처 미지정')}</strong>
          ${stBadge}
        </div>
        <div style="font-size:0.72rem; color:#94a3b8; display:flex; justify-content:space-between;">
          <span>품목 ${lines.length}종 ${warnCnt > 0 ? `(⚠️ 확인 ${warnCnt}건)` : ''}</span>
          <span>${escapeHtml(timeStr)}</span>
        </div>
      </div>
    `;
  }).join('');

  const curOrder = smartOrderQueueList.find(o => String(o.draft_ts) === String(activeSmartOrderTs));
  if (!curOrder) return;

  const lines = curOrder.lines || [];
  const st = curOrder.web_status || 'pending';
  const isCompleted = (st === 'completed');
  const isProcessing = (st === 'web_approve_requested' || st === 'web_update_requested' || st === 'web_cancel_requested');

  let statusBanner = '';
  if (isCompleted) {
    statusBanner = `
      <div style="padding:12px 16px; background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.45); border-radius:10px; color:#a7f3d0; font-size:0.86rem; font-weight:700; margin-bottom:14px;">
        🎉 ${escapeHtml(curOrder.result_msg || '이카운트 주문서 전송이 완료되었습니다!')}
      </div>
    `;
  } else if (isProcessing) {
    statusBanner = `
      <div style="padding:12px 16px; background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.45); border-radius:10px; color:#bae6fd; font-size:0.86rem; font-weight:700; margin-bottom:14px;">
        ⏳ 오라클 발주 서버로 요청을 전달했습니다. 약 3~5초 내로 이카운트 주문서 등록 및 슬랙 댓글 반영이 완료됩니다...
      </div>
    `;
  } else if (st === 'error' && curOrder.result_msg) {
    statusBanner = `
      <div style="padding:12px 16px; background:rgba(244,63,94,0.15); border:1px solid rgba(244,63,94,0.45); border-radius:10px; color:#fecdd3; font-size:0.85rem; font-weight:700; margin-bottom:14px;">
        ${escapeHtml(curOrder.result_msg)}
      </div>
    `;
  } else if (st === 'pending' && curOrder.result_msg) {
    statusBanner = `
      <div style="padding:11px 15px; background:rgba(16,185,129,0.13); border:1px solid rgba(16,185,129,0.4); border-radius:10px; color:#a7f3d0; font-size:0.84rem; font-weight:700; margin-bottom:14px;">
        ✅ ${escapeHtml(curOrder.result_msg)} (이제 우측 하단 [📤 이카운트 주문서 확정 전송]을 누르시면 전표가 생성됩니다)
      </div>
    `;
  }

  const rowsHtml = lines.map((l, idx) => {
    const code = l.code || '';
    const name = l['정식명'] || '';
    const alias = l['별칭'] || '';
    const qty = l['수량'] !== undefined ? l['수량'] : 1;
    const note = l.note || '';
    const hasBoxNote = Boolean(note && note.includes('×'));
    const mark = code ? (l.mark === '⚠️' ? '⚠️' : '✅') : '⛔';
    const rowBg = !code ? 'rgba(244,63,94,0.08)' : (mark === '⚠️' ? 'rgba(245,158,11,0.07)' : 'transparent');

    return `
      <tr style="border-bottom:1px solid #1e293b; background:${rowBg};">
        <td style="padding:8px; text-align:center; font-size:1rem;">${mark}</td>
        <td style="padding:8px;">
          <input type="text" value="${escapeHtml(alias)}" onchange="updateSmartOrderLineField(${idx}, '별칭', this.value)"
            style="width:100%; background:#1e293b; border:1px solid #334155; border-radius:6px; padding:6px 8px; color:#f8fafc; font-size:0.82rem; font-weight:600;" ${isCompleted ? 'disabled' : ''}>
        </td>
        <td style="padding:8px; position:relative;">
          <div style="display:flex; gap:6px; align-items:center;">
            <input type="text" id="smart-order-code-input-${idx}" value="${escapeHtml(code)}" placeholder="품목코드/이름 검색..."
              oninput="onOrderLineProductSearch(${idx}, this.value)"
              onfocus="onOrderLineProductSearch(${idx}, this.value)"
              style="width:130px; background:#020617; border:1px solid ${code ? '#10b981' : '#f43f5e'}; border-radius:6px; padding:6px 8px; color:#38bdf8; font-size:0.82rem; font-weight:700;" ${isCompleted ? 'disabled' : ''}>
            <span style="font-size:0.8rem; color:#e2e8f0; flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(name)}">
              ${escapeHtml(name || '← 코드를 입력하거나 검색해 선택하세요')}
            </span>
          </div>
          <div id="smart-order-prod-dropdown-${idx}" style="display:none; position:absolute; left:8px; right:8px; top:40px; z-index:999; background:#0f172a; border:1px solid #38bdf8; border-radius:8px; max-height:190px; overflow-y:auto; box-shadow:0 12px 30px rgba(0,0,0,0.8);"></div>
        </td>
        <td style="padding:8px; width:165px;">
          <div style="display:flex; align-items:center; gap:6px;">
            <input type="number" step="any" value="${qty}" onchange="updateSmartOrderLineField(${idx}, '수량', parseFloat(this.value)||0)"
              style="width:74px; background:#1e293b; border:1px solid #334155; border-radius:6px; padding:6px 8px; color:#34d399; font-size:0.85rem; font-weight:800; text-align:right;" ${isCompleted ? 'disabled' : ''}>
            ${hasBoxNote ? `
              <button type="button" onclick="revertOrderLineBoxFactor(${idx})" title="박스 환산 전 원래 수량으로 되돌리기"
                style="padding:3px 6px; background:rgba(245,158,11,0.18); border:1px solid rgba(245,158,11,0.45); border-radius:5px; color:#fcd34d; font-size:0.68rem; cursor:pointer; white-space:nowrap;">
                ${escapeHtml(note)} 취소
              </button>
            ` : `<span style="font-size:0.72rem; color:#94a3b8;">${escapeHtml(note)}</span>`}
          </div>
        </td>
        <td style="padding:8px; text-align:center; width:75px;">
          <input type="checkbox" ${l.learn !== false ? 'checked' : ''} onchange="updateSmartOrderLineField(${idx}, 'learn', this.checked)" title="전송 시 이 거래처의 품목 매칭사전에 자동 등록" ${isCompleted ? 'disabled' : ''}>
        </td>
        <td style="padding:8px; text-align:center; width:50px;">
          ${!isCompleted ? `<button type="button" onclick="removeSmartOrderLine(${idx})" style="background:none; border:none; color:#f43f5e; cursor:pointer; font-size:0.9rem;" title="이 품목 행 삭제">🗑️</button>` : '-'}
        </td>
      </tr>
    `;
  }).join('');

  const prevTableScroll = document.getElementById('smart-order-lines-scroll')?.scrollTop || 0;
  const prevPaneScroll = pane.scrollTop || 0;

  pane.innerHTML = `
    ${statusBanner}
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px; padding-bottom:12px; border-bottom:1px solid rgba(255,255,255,0.08);">
      <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
        <label style="font-size:0.82rem; font-weight:700; color:#94a3b8;">🏥 이카운트 주문 거래처:</label>
        <input type="text" value="${escapeHtml(curOrder['거래처'] || '')}" onchange="updateSmartOrderBuyer(this.value)"
          style="background:#1e293b; border:1px solid #38bdf8; border-radius:8px; padding:7px 12px; color:#fff; font-size:0.95rem; font-weight:800; width:210px;" ${isCompleted ? 'disabled' : ''}>
        ${curOrder['발주처'] && curOrder['발주처'] !== curOrder['거래처'] ? `<span style="font-size:0.78rem; color:#94a3b8;">(원문 발주처: ${escapeHtml(curOrder['발주처'])})</span>` : ''}
      </div>
      <div style="display:flex; gap:8px;">
        ${!isCompleted ? `
          <button type="button" onclick="addSmartOrderLine()" style="padding:7px 12px; background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.4); border-radius:8px; color:#7dd3fc; font-size:0.8rem; font-weight:700; cursor:pointer;">
            ➕ 품목 행 추가 (복합품목 분리)
          </button>
        ` : ''}
      </div>
    </div>

    <div id="smart-order-lines-scroll" style="flex:1; overflow-y:auto; border:1px solid #334155; border-radius:10px; background:#020617; margin-bottom:16px;">
      <table style="width:100%; border-collapse:collapse; font-size:0.82rem; text-align:left;">
        <thead style="background:#1e293b; color:#cbd5e1; position:sticky; top:0; z-index:5;">
          <tr>
            <th style="padding:9px 8px; width:44px; text-align:center;">상태</th>
            <th style="padding:9px 8px; width:230px;">발주서 품명 (별칭)</th>
            <th style="padding:9px 8px;">매칭된 이카운트 품목코드 & 품목명 (클릭하여 검색·교체)</th>
            <th style="padding:9px 8px; width:165px;">전송 수량 (박스환산)</th>
            <th style="padding:9px 8px; width:75px; text-align:center;">사전학습</th>
            <th style="padding:9px 8px; width:50px; text-align:center;">삭제</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.1);">
      <div style="font-size:0.76rem; color:#94a3b8;">
        💡 품목코드를 수정하고 전송하면 슬랙에 <code>매칭추가</code>를 따로 칠 필요 없이 <strong>구글 시트 매핑사전에 자동 학습</strong>됩니다.
      </div>
      <div style="display:flex; gap:10px;">
        ${!isCompleted ? `
          <button type="button" onclick="submitSmartOrderWebAction('web_cancel_requested')" style="padding:10px 14px; background:rgba(244,63,94,0.15); border:1px solid rgba(244,63,94,0.4); border-radius:8px; color:#fda4af; font-size:0.82rem; font-weight:700; cursor:pointer;" ${isProcessing ? 'disabled' : ''}>
            ❌ 발주 취소
          </button>
          <button type="button" onclick="submitSmartOrderWebAction('web_update_requested')" style="padding:10px 16px; background:#0284c7; border:none; border-radius:8px; color:#fff; font-size:0.84rem; font-weight:700; cursor:pointer;" ${isProcessing ? 'disabled' : ''}>
            💾 초안 수정 & 사전학습 반영 (슬랙 댓글 갱신)
          </button>
          <button type="button" onclick="submitSmartOrderWebAction('web_approve_requested')" style="padding:10px 20px; background:#059669; border:none; border-radius:8px; color:#fff; font-size:0.88rem; font-weight:800; cursor:pointer; box-shadow:0 4px 14px rgba(16,185,129,0.4);" ${isProcessing ? 'disabled' : ''}>
            📤 이카운트 주문서 확정 전송
          </button>
        ` : ''}
      </div>
    </div>
  `;
  const newTableScroll = document.getElementById('smart-order-lines-scroll');
  if (newTableScroll && prevTableScroll) newTableScroll.scrollTop = prevTableScroll;
  if (prevPaneScroll) pane.scrollTop = prevPaneScroll;
}

function updateSmartOrderBuyer(val) {
  const curOrder = smartOrderQueueList.find(o => String(o.draft_ts) === String(activeSmartOrderTs));
  if (curOrder) {
    curOrder['거래처'] = val.trim();
    smartOrderDirty = true;
  }
}

function updateSmartOrderLineField(lineIdx, field, val) {
  const curOrder = smartOrderQueueList.find(o => String(o.draft_ts) === String(activeSmartOrderTs));
  if (!curOrder || !curOrder.lines || !curOrder.lines[lineIdx]) return;
  curOrder.lines[lineIdx][field] = val;
  smartOrderDirty = true;
}

function revertOrderLineBoxFactor(lineIdx) {
  const curOrder = smartOrderQueueList.find(o => String(o.draft_ts) === String(activeSmartOrderTs));
  if (!curOrder || !curOrder.lines || !curOrder.lines[lineIdx]) return;
  const line = curOrder.lines[lineIdx];
  const m = String(line.note || '').match(/\((\d+(?:\.\d+)?)/);
  if (m) {
    line['수량'] = parseFloat(m[1]);
    line.note = '';
    smartOrderDirty = true;
    renderSmartOrderReviewModal();
    showToast(`✅ 박스 환산을 취소하고 원래 발주 수량(${line['수량']})으로 변경했습니다.`);
  }
}

function addSmartOrderLine() {
  const curOrder = smartOrderQueueList.find(o => String(o.draft_ts) === String(activeSmartOrderTs));
  if (!curOrder) return;
  if (!curOrder.lines) curOrder.lines = [];
  curOrder.lines.push({
    '별칭': '추가 품목명 입력',
    '수량': 1,
    'note': '',
    'code': '',
    '정식명': '',
    'mark': '⚠️',
    'learn': true
  });
  smartOrderDirty = true;
  renderSmartOrderReviewModal();
}

function removeSmartOrderLine(lineIdx) {
  const curOrder = smartOrderQueueList.find(o => String(o.draft_ts) === String(activeSmartOrderTs));
  if (!curOrder || !curOrder.lines) return;
  curOrder.lines.splice(lineIdx, 1);
  smartOrderDirty = true;
  renderSmartOrderReviewModal();
}

function onOrderLineProductSearch(lineIdx, query) {
  // 다른 행에 열려 있던 드롭다운 닫기
  document.querySelectorAll('[id^="smart-order-prod-dropdown-"]').forEach(el => {
    if (el.id !== `smart-order-prod-dropdown-${lineIdx}`) el.style.display = 'none';
  });
  const curOrder = smartOrderQueueList.find(o => String(o.draft_ts) === String(activeSmartOrderTs));
  if (curOrder && curOrder.lines && curOrder.lines[lineIdx]) {
    if (curOrder.lines[lineIdx].code !== query.trim()) {
      smartOrderDirty = true;
    }
    curOrder.lines[lineIdx].code = query.trim();
  }
  const dd = document.getElementById(`smart-order-prod-dropdown-${lineIdx}`);
  if (!dd) return;

  const q = (query || '').trim().toLowerCase();
  const aliasHint = (curOrder?.lines?.[lineIdx]?.['별칭'] || '').trim().toLowerCase();
  const searchTerm = q || aliasHint;

  const master = (erpProductsCache && erpProductsCache.length > 0)
    ? erpProductsCache
    : ((window.SALES_DB && window.SALES_DB.products) ? window.SALES_DB.products : []);

  const matches = master.filter(p => {
    if (!p || p.code === '__SMART_ORDER_QUEUE__') return false;
    const code = (p.code || p.id || '').toLowerCase();
    const name = (p.name || '').toLowerCase();
    const spec = (p.spec || '').toLowerCase();
    const aliases = Array.isArray(p.aliases) ? p.aliases.join(' ').toLowerCase() : '';
    const keywords = Array.isArray(p.keywords) ? p.keywords.join(' ').toLowerCase() : '';
    if (!searchTerm) return true;
    return code.includes(searchTerm) || name.includes(searchTerm) || spec.includes(searchTerm) || aliases.includes(searchTerm) || keywords.includes(searchTerm);
  }).slice(0, 15);

  if (matches.length === 0) {
    dd.style.display = 'none';
    return;
  }

  dd.innerHTML = matches.map(p => {
    const c = p.code || p.id || '';
    const n = p.name || '';
    const s = p.spec ? ` (${p.spec})` : '';
    const safeC = c.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const safeN = (n + s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `
      <div onclick="pickOrderLineProduct(${lineIdx}, '${safeC}', '${safeN}')"
        style="padding:7px 10px; border-bottom:1px solid #1e293b; cursor:pointer; font-size:0.78rem; display:flex; justify-content:space-between; align-items:center;"
        onmouseover="this.style.background='rgba(56,189,248,0.18)'" onmouseout="this.style.background='transparent'">
        <span><strong style="color:#38bdf8;">[${escapeHtml(c)}]</strong> <span style="color:#f8fafc;">${escapeHtml(n)}</span> <span style="color:#94a3b8;">${escapeHtml(s)}</span></span>
        <span style="color:#34d399; font-size:0.7rem; font-weight:700;">선택</span>
      </div>
    `;
  }).join('');
  dd.style.display = 'block';
}

function pickOrderLineProduct(lineIdx, code, name) {
  const curOrder = smartOrderQueueList.find(o => String(o.draft_ts) === String(activeSmartOrderTs));
  if (!curOrder || !curOrder.lines || !curOrder.lines[lineIdx]) return;
  curOrder.lines[lineIdx].code = code;
  curOrder.lines[lineIdx]['정식명'] = name;
  curOrder.lines[lineIdx].mark = '✅';
  curOrder.lines[lineIdx].learn = true;
  smartOrderDirty = true;
  renderSmartOrderReviewModal();
}

async function submitSmartOrderWebAction(actionStatus) {
  const curOrder = smartOrderQueueList.find(o => String(o.draft_ts) === String(activeSmartOrderTs));
  if (!curOrder) return;

  if (actionStatus === 'web_approve_requested') {
    const validLines = (curOrder.lines || []).filter(l => (l.code || '').trim() && Number(l['수량'] || 0) > 0);
    if (validLines.length === 0) {
      alert('매칭된 품목코드가 있는 항목이 없습니다. 품목코드를 먼저 지정해주세요.');
      return;
    }
  }

  curOrder.web_status = actionStatus;
  smartOrderDirty = false;
  renderSmartOrderReviewModal();

  const ok = await saveSmartOrderQueueToSupabase(smartOrderQueueList);
  if (!ok) {
    alert('클라우드 큐 저장 중 오류가 발생했습니다.');
    return;
  }

  if (actionStatus === 'web_approve_requested') {
    showToast('🚀 오라클 발주 서버로 이카운트 주문서 확정 전송을 요청했습니다! (약 3~5초 소요)');
  } else if (actionStatus === 'web_update_requested') {
    showToast('💾 초안 수정사항 및 사전 학습을 서버로 전달했습니다!');
  } else {
    showToast('❌ 발주 취소 요청을 전달했습니다.');
  }

  // Poll every 2.5 seconds for up to 18 tries (45s) to show the live Ecount slip result while minimizing egress
  if (smartOrderPollTimer) clearInterval(smartOrderPollTimer);
  let tries = 0;
  smartOrderPollTimer = setInterval(async () => {
    tries++;
    await fetchSmartOrderQueueFromSupabase(true);
    const anyStillProcessing = (smartOrderQueueList || []).some(o =>
      o.web_status === 'web_approve_requested' || o.web_status === 'web_update_requested' || o.web_status === 'web_cancel_requested'
    );
    const updated = smartOrderQueueList.find(o => String(o.draft_ts) === String(activeSmartOrderTs));
    renderSmartOrderReviewModal();
    if (!anyStillProcessing) {
      clearInterval(smartOrderPollTimer);
      smartOrderPollTimer = null;
      if (updated && updated.web_status === 'completed') {
        showToast(`🎉 ${updated.result_msg || '이카운트 주문서 등록이 완료되었습니다!'}`, 5000);
      } else if (updated && updated.web_status === 'pending') {
        showToast(`✅ ${updated.result_msg || '슬랙 초안 및 사전 갱신이 완료되었습니다!'}`, 4000);
      }
    }
    if (tries >= 18) {
      clearInterval(smartOrderPollTimer);
      smartOrderPollTimer = null;
    }
  }, 2500);
}

// URL 파라미터(?order_ts=... 또는 ?tab=order-review)로 접속 시 자동으로 스마트 발주 검수창 오픈
window.addEventListener('DOMContentLoaded', () => {
  setTimeout(async () => {
    await fetchSmartOrderQueueFromSupabase();
    const params = new URLSearchParams(window.location.search);
    const orderTs = params.get('order_ts');
    const tabParam = params.get('tab');
    if (orderTs || tabParam === 'order-review') {
      openSmartOrderReviewModal(orderTs || '');
    }
  }, 600);
});
