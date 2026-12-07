// 월별 달성률 기록: 요약보고서의 '9월 / 10월 / 11월 달성률' 표에 씁니다.
//   doc.monthly["2026-09"] = { cur: {지표id: 값}, rate: {지표id: 달성률}, idx: {지수id: 달성률} }
//   rate·idx 는 결과보고 자료에서 옮긴 값(있으면 우선), 없으면 화면에서 cur ÷ 목표로 계산합니다.
// 저장할 때마다 실적 기준일(asOfDate)이 속한 달의 값을 갱신합니다.

const SEED = {
  "2026-09": {
    rate: { f1: 100.0, f2: 11.5, f3: 89.9, s1: 81.1, s2: 0.0, g1: 98.9, g2: 63.7, g3: 90.0, r1: 90.0, r2: 64.4, r3: 66.7 },
    idx: { future: 70.8, student: 38.9, glocal: 83.1, social: 73.5 },
  },
  "2026-10": {
    rate: { f1: 100.0, f2: 201.6, f3: 90.0, s1: 81.1, s2: 97.9, g1: 99.5, g2: 63.7, g3: 90.0, r1: 90.0, r2: 71.2, r3: 85.2 },
    idx: { future: 121.3, student: 89.9, glocal: 83.3, social: 82.4 },
  },
  "2026-11": {
    rate: { f1: 100.0, f2: 201.6, f3: 101.4, s1: 94.4, s2: 97.9, g1: 99.6, g2: 63.7, g3: 90.0, r1: 90.0, r2: 78.8, r3: 107.4 },
    idx: { future: 127.8, student: 96.2, glocal: 83.3, social: 92.9 },
  },
};

/* 결과보고에 쓴 9~11월 달성률을 한 번 넣음 */
export function seedMonthly(doc) {
  if (!doc || !doc.meta || doc.meta.monthlySeed) return;
  doc.monthly = doc.monthly && typeof doc.monthly === "object" ? doc.monthly : {};
  Object.keys(SEED).forEach((ym) => {
    const m = doc.monthly[ym] || {};
    doc.monthly[ym] = Object.assign({}, m, { rate: Object.assign({}, SEED[ym].rate, m.rate || {}), idx: Object.assign({}, SEED[ym].idx, m.idx || {}) });
  });
  doc.meta.monthlySeed = 1;
}

/* 실적 기준일이 속한 달의 현재값을 기록 (그 달의 옮겨 둔 달성률은 새 입력으로 대체) */
export function snapshotMonth(doc) {
  if (!doc || !doc.meta) return;
  const ym = String(doc.meta.asOfDate || "").slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(ym)) return;
  doc.monthly = doc.monthly && typeof doc.monthly === "object" ? doc.monthly : {};
  const cur = {};
  (doc.indices || []).forEach((ix) => (ix.items || []).forEach((it) => {
    cur[it.id] = it.status === "missing" ? null : (typeof it.current === "number" ? it.current : null);
  }));
  doc.monthly[ym] = { cur, at: new Date().toISOString() };
  const keys = Object.keys(doc.monthly).sort();
  keys.slice(0, Math.max(0, keys.length - 36)).forEach((k) => delete doc.monthly[k]); // 3년치만 보관
}
