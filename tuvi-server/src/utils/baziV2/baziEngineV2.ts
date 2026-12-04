/**
 * BaZi Engine V2 — Solar-Term pillars, Dạ Tý/Tảo Tý, roots, 4-gate hóa, interactions.
 * Isolated from legacy batTu.js / Tử Vi helpers.
 */

import { LunarDate } from "@nghiavuive/lunar_date_vi";
import {
  CAN_ELEMENT,
  CHI_ELEMENT,
  HIDDEN_STEMS,
  VAULT_TAG,
  NGU_HOP,
  THIEN_CAN_XUNG,
  THIEN_CAN_KHAC,
  LUC_HOP,
  LUC_XUNG,
  TUONG_HAI,
  TUONG_PHA,
  NHI_HINH,
  TU_HINH,
  TAM_HOI,
  TAM_HOP,
  TAM_HINH,
  CARDINAL_CHI,
  FIRE_HOT_TOKENS,
  WATER_WET_TOKENS,
  Element,
  HiddenRole,
  TenGod,
  canName,
  chiName,
  tenGodOf,
  tenGodOfBranch,
  noiTruRelation,
  yearStemBranch,
  stepStem,
  stepBranch,
  births,
  sortedPairKey,
} from "./baziDictionary";
import {
  findJieBracket,
  formatTermLocal,
  getLapXuan,
  jdFromDate,
  jdFromYmdHms,
  ymdFromJdUtc,
  SolarTermEntry,
} from "./baziSolarTerms";

type MaybeNum = number | string | null;

/**
 * Dynamic slice accepted from callers. Supports both:
 * - native Layer 1 timeline shapes (`type` + year/month/day/hour/startYear/endYear)
 * - legacy V2 keys (namXemDaiVan, namXemTieuVan, ...).
 */
export interface DynamicSliceInput {
  // Native Layer 1 V5.0 timeline fields (optional)
  type?: "decade" | "year" | "month" | "day" | "hour";
  year?: MaybeNum;
  month?: MaybeNum;
  day?: MaybeNum;
  hour?: MaybeNum;
  startYear?: MaybeNum;
  endYear?: MaybeNum;
  // Existing V2 fields (optional)
  onlyDecade?: boolean;
  namXemDaiVan?: MaybeNum;
  namXemTieuVan?: MaybeNum;
  thangLuuNguyet?: MaybeNum;
  ngayLuuNhat?: MaybeNum;
  gioThoiVan?: MaybeNum;
}

export interface NormalizedDynamicSlice {
  onlyDecade: boolean;
  namXemDaiVan?: number;
  horizonEndYear?: number;
  namXemTieuVan?: number;
  thangLuuNguyet?: number;
  ngayLuuNhat?: number;
  gioThoiVan?: number;
  /**
   * True for native Layer 1 timelines (`type` provided): their month/day are
   * Gregorian calendar values and are never reinterpreted as lunar dates.
   */
  solarCalendar?: boolean;
}

export interface BatchProfileInput {
  hoTen?: string | null;
  ngaySinh: number | string;
  thangSinh: number | string;
  namSinh: number | string;
  /** null / undefined = unknown birth hour (never coerced to 0). */
  gioSinh?: number | string | null;
  phutSinh?: number | string | null;
  gioiTinh: "nam" | "nu" | 1 | -1 | string | number;
  duongLich?: boolean;
  amLich?: boolean | string | null;
  boTruGio?: boolean | string | null;
  timeZone?: number | string | null;
  slices?: DynamicSliceInput[];
}

export interface BatchBaziRequestBody {
  profiles: BatchProfileInput[];
}

export interface BaziV2QueryInput {
  hoTen: string;
  ngaySinh: number;
  thangSinh: number;
  namSinh: number;
  gioSinh?: number;
  phutSinh?: number;
  gioiTinh: number;
  duongLich: boolean;
  boTruGio: boolean;
  timeZone: number;
  namXemDaiVan?: number;
  namXemTieuVan?: number;
  thangLuuNguyet?: number;
  ngayLuuNhat?: number;
  gioThoiVan?: number;
  onlyDecade?: boolean;
}

export interface StemRootInfo {
  label: string;
  rootCount: number;
  tier: "VÔ_CĂN" | "ĐƠN_CĂN" | "ĐA_CĂN";
  warnings: string[];
  banTrungCount: number;
  hasDuOnly: boolean;
}

export interface PillarInfo {
  key: string;
  label: string;
  can: number;
  chi: number;
  canTenGod: TenGod;
  chiTenGod: TenGod;
  root: StemRootInfo;
  vaultTag?: string;
  noiTru: string;
  hourGateLabel?: string;
  danThau?: boolean;
}

export interface HiddenExposure {
  can: number;
  role: HiddenRole;
  status: "ĐãThấu" | "PhụcTàng" | "ChưaThấuTrên3Trụ";
  tenGod: TenGod;
}

export interface DecadePillar {
  index: number;
  can: number;
  chi: number;
  yearStart: number;
  yearEnd: number;
  isCurrent: boolean;
  interactionsSummary: string;
}

export interface AnnualPillar {
  year: number;
  can: number;
  chi: number;
}

export interface InteractionHit {
  kind: string;
  text: string;
  pillars: string[];
}

export interface HorizonYearEntry {
  year: number;
  can: number;
  chi: number;
  canTenGod: TenGod;
  chiTenGod: TenGod;
  danThau: boolean;
  /** Stem + branch hits involving the annual pillar (LN) only. */
  hits: string[];
}

export interface HorizonDecadeGroup {
  /** undefined → years before the first Major Luck Decade ("Trước Đại Vận 1"). */
  dec?: DecadePillar;
  subStart: number;
  subEnd: number;
  years: HorizonYearEntry[];
}

export interface DynamicSliceResult {
  label: string;
  horizonScan?: HorizonDecadeGroup[];
  daiVan?: PillarInfo;
  tieuVan?: PillarInfo;
  nguyetVan?: PillarInfo;
  nhatVan?: PillarInfo;
  thoiVan?: PillarInfo;
  stemInteractions: InteractionHit[];
  branchInteractions: InteractionHit[];
}

export interface BaziChartV2 {
  input: BaziV2QueryInput;
  solarD: number;
  solarM: number;
  solarY: number;
  birthJdUtc: number;
  sysClock: { day: number; month: number; year: number };
  ageAtSys: number;
  hourGate: "FULL_8_CHARS" | "MISSING_6_CHARS";
  boundaryNote?: string;
  p1: PillarInfo;
  p2: PillarInfo;
  p3: PillarInfo;
  p4?: PillarInfo;
  natalStems: number[];
  natalBranches: number[];
  hiddenExposures: Record<string, HiddenExposure[]>;
  dmRoot: StemRootInfo;
  nenTai: "ĐÃ_ĐỦ_NỀN_TẢI_TÀI" | "NỀN_TẢI_MỎNG";
  hopHoaVerdict: string;
  staticStemInteractions: InteractionHit[];
  staticBranchInteractions: InteractionHit[];
  ageStartDecade: number;
  yearStartDecade: number;
  decades: DecadePillar[];
  currentDecade?: DecadePillar;
  tieuVanList: AnnualPillar[];
  dynamicSlices: DynamicSliceResult[];
}

/** Never use `||` on 0 — preserve giosinh=0 / giothoivan=0. */
export function parseOptionalInt(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = typeof value === "number" ? value : parseInt(String(value), 10);
  return Number.isFinite(n) ? n : undefined;
}

export function parseBoTruGio(
  raw: unknown,
  gioSinh: number | undefined
): boolean {
  if (gioSinh === undefined) return true;
  if (raw === true) return true;
  if (typeof raw === "string") {
    const v = raw.toLowerCase();
    if (v === "on" || v === "true" || v === "1") return true;
  }
  return false;
}

export function normalizeGioiTinh(raw: unknown): number {
  if (raw === 1) return 1;
  if (raw === -1 || raw === 0) return -1;
  if (typeof raw === "string") {
    const v = raw.trim().toLowerCase();
    if (v === "nam" || v === "male" || v === "m" || v === "1") return 1;
    if (
      v === "nu" ||
      v === "nữ" ||
      v === "female" ||
      v === "f" ||
      v === "-1" ||
      v === "0"
    ) {
      return -1;
    }
  }
  throw new Error("gioiTinh is required (nam|nu|male|female|1|-1)");
}

/**
 * Normalize a dynamic slice (native Layer 1 timeline OR legacy V2 keys).
 * Uses parseOptionalInt everywhere — never `||` — so hour 0 (Tảo Tý) is preserved.
 */
export function normalizeDynamicSlice(
  rawSlice: DynamicSliceInput
): NormalizedDynamicSlice {
  const s: DynamicSliceInput = rawSlice ?? {};
  const type = s.type;
  const native = type !== undefined && type !== null;

  const startYearRaw =
    parseOptionalInt(s.startYear) ?? parseOptionalInt(s.namXemDaiVan);
  const yearRaw =
    parseOptionalInt(s.year) ?? parseOptionalInt(s.namXemTieuVan);

  if (
    type === "decade" ||
    s.onlyDecade === true ||
    (startYearRaw !== undefined && yearRaw === undefined)
  ) {
    const yStart =
      parseOptionalInt(s.startYear) ??
      parseOptionalInt(s.namXemDaiVan) ??
      parseOptionalInt(s.year);
    const rawEnd = parseOptionalInt(s.endYear);
    const yEnd =
      rawEnd !== undefined && yStart !== undefined && rawEnd >= yStart
        ? Math.min(rawEnd, yStart + 24)
        : undefined;
    return {
      onlyDecade: true,
      namXemDaiVan: yStart,
      horizonEndYear: yEnd,
      ...(native ? { solarCalendar: true } : {}),
    };
  }

  if (type === "year") {
    const y = parseOptionalInt(s.year) ?? parseOptionalInt(s.namXemTieuVan);
    return {
      onlyDecade: false,
      namXemDaiVan: parseOptionalInt(s.namXemDaiVan) ?? y,
      namXemTieuVan: y,
      solarCalendar: true,
    };
  }

  if (type === "month" || type === "day" || type === "hour") {
    const y = parseOptionalInt(s.year) ?? parseOptionalInt(s.namXemTieuVan);
    const out: NormalizedDynamicSlice = {
      onlyDecade: false,
      namXemDaiVan: parseOptionalInt(s.namXemDaiVan) ?? y,
      namXemTieuVan: y,
      thangLuuNguyet:
        parseOptionalInt(s.month) ?? parseOptionalInt(s.thangLuuNguyet),
      solarCalendar: true,
    };
    if (type === "day" || type === "hour") {
      out.ngayLuuNhat =
        parseOptionalInt(s.day) ?? parseOptionalInt(s.ngayLuuNhat);
    }
    if (type === "hour") {
      out.gioThoiVan =
        parseOptionalInt(s.hour) ?? parseOptionalInt(s.gioThoiVan);
    }
    return out;
  }

  // `type` omitted → legacy V2 keys.
  return {
    onlyDecade: false,
    namXemDaiVan: parseOptionalInt(s.namXemDaiVan),
    namXemTieuVan: parseOptionalInt(s.namXemTieuVan),
    thangLuuNguyet: parseOptionalInt(s.thangLuuNguyet),
    ngayLuuNhat: parseOptionalInt(s.ngayLuuNhat),
    gioThoiVan: parseOptionalInt(s.gioThoiVan),
  };
}

/** Explicit 2-hour shichen clock range for a dynamic hour slice (0 = Tảo Tý, 23 = Dạ Tý). */
export function formatDynamicHourRange(rawHour: number): string {
  if (rawHour === 0) return "00:00-00:59 (Tảo Tý)";
  if (rawHour === 23) {
    return "23:00-23:59 (Dạ Tý - giữ Trụ Ngày, đổi Can Giờ)";
  }
  const startH = Math.floor((rawHour + 1) / 2) * 2 - 1;
  const endH = startH + 1;
  const p2 = (n: number) => String(n).padStart(2, "0");
  return `${p2(startH)}:00-${p2(endH)}:59`;
}

function lunarToSolar(
  day: number,
  month: number,
  year: number
): { d: number; m: number; y: number } {
  const ld = new LunarDate({ day, month, year });
  ld.init();
  const sd = ld.toSolarDate().get();
  return { d: sd.day, m: sd.month, y: sd.year };
}

export function resolveHourPillar(
  canNgay: number,
  rawHour: number
): {
  canGio: number;
  chiGio: number;
  label: string;
  baseDayCan: number;
} {
  let chiGio: number;
  let baseDayCan: number;
  let label: string;

  if (rawHour === 0) {
    chiGio = 1;
    baseDayCan = canNgay;
    label = "Tảo Tý (00:00-00:59)";
  } else if (rawHour === 23) {
    chiGio = 1;
    baseDayCan = (canNgay % 10) + 1;
    label = "Dạ Tý (23:00-23:59 - giữ Trụ Ngày, đổi Can Giờ)";
  } else {
    chiGio = Math.floor((rawHour + 1) / 2) + 1;
    baseDayCan = canNgay;
    label = `${String(rawHour).padStart(2, "0")}:00`;
  }

  const canTy = ((baseDayCan - 1) % 5) * 2 + 1;
  const canGio = ((canTy - 1 + (chiGio - 1)) % 10) + 1;
  return { canGio, chiGio, label, baseDayCan };
}

export function resolveSolarBaziYearMonth(
  solarY: number,
  solarM: number,
  solarD: number,
  hour: number,
  minute: number,
  timeZone: number
): {
  baziYear: number;
  canNam: number;
  chiNam: number;
  canThang: number;
  chiThang: number;
  currentJie: SolarTermEntry;
  nextJie: SolarTermEntry;
  birthJdUtc: number;
} {
  const birthJdUtc =
    jdFromYmdHms(solarY, solarM, solarD, hour, minute) - timeZone / 24;
  const lapXuan = getLapXuan(solarY);
  const baziYear = birthJdUtc < lapXuan.jdUtc ? solarY - 1 : solarY;
  const { can: canNam, chi: chiNam } = yearStemBranch(baziYear);
  const { currentJie, nextJie } = findJieBracket(birthJdUtc, solarY);
  const chiThang = currentJie.baziChiIndex;
  const canDan = (((canNam - 1) % 5) * 2 + 2) % 10 + 1;
  const offset = (chiThang - 3 + 12) % 12;
  const canThang = ((canDan - 1 + offset) % 10) + 1;
  return {
    baziYear,
    canNam,
    chiNam,
    canThang,
    chiThang,
    currentJie,
    nextJie,
    birthJdUtc,
  };
}

function isScorchedEarthMetal(
  natalStems: number[],
  natalBranches: number[]
): boolean {
  const branches = new Set(natalBranches);
  const fireFrame =
    (branches.has(3) && branches.has(7) && branches.has(11)) ||
    (branches.has(6) && branches.has(7) && branches.has(8));

  let fireHot = 0;
  let waterWet = 0;
  for (const c of natalStems) {
    if (FIRE_HOT_TOKENS.has(`can:${c}`)) fireHot++;
    if (WATER_WET_TOKENS.has(`can:${c}`)) waterWet++;
  }
  for (const ch of natalBranches) {
    if (FIRE_HOT_TOKENS.has(`chi:${ch}`)) fireHot++;
    if (WATER_WET_TOKENS.has(`chi:${ch}`)) waterWet++;
  }
  return (fireFrame || fireHot >= 4) && waterWet === 0;
}

export function analyzeStemRoots(
  stem: number,
  natalBranches: number[],
  natalStems: number[],
  pillarKeys: string[],
  natalLucXungBranches: Set<number>
): StemRootInfo {
  const warnings: string[] = [];
  const el = CAN_ELEMENT[stem];
  const scorched = el === "Kim" && isScorchedEarthMetal(natalStems, natalBranches);
  const roots: Array<{ chi: number; key: string; role: HiddenRole }> = [];

  natalBranches.forEach((chi, idx) => {
    for (const h of HIDDEN_STEMS[chi]) {
      if (CAN_ELEMENT[h.can] !== el) continue;
      if (scorched && (chi === 6 || chi === 11)) {
        warnings.push(`[${chiName(chi)}-${pillarKeys[idx]}:TáoNhiệtBấtTrợKim]`);
        continue;
      }
      roots.push({ chi, key: pillarKeys[idx], role: h.role });
    }
  });

  const uniqueWarn = [...new Set(warnings)];
  const banTrung = roots.filter((r) => r.role === "Bản" || r.role === "Trung");
  const rootCount = roots.length;
  let tier: StemRootInfo["tier"] = "VÔ_CĂN";
  if (rootCount === 1) tier = "ĐƠN_CĂN";
  else if (rootCount >= 2) tier = "ĐA_CĂN";

  if (rootCount === 1 && natalLucXungBranches.has(roots[0].chi)) {
    uniqueWarn.push("[CẢNH BÁO: Độc căn bị xung động]");
  }

  const label =
    rootCount === 0
      ? "HưThấu(0 gốc)"
      : `ThựcThấu(gốc: ${roots
          .map((r) => `${chiName(r.chi)}-${r.key}(${r.role})`)
          .join(", ")})`;

  return {
    label,
    rootCount,
    tier,
    warnings: uniqueWarn,
    banTrungCount: banTrung.length,
    hasDuOnly: rootCount > 0 && banTrung.length === 0,
  };
}

function collectNatalLucXung(branches: number[]): Set<number> {
  const hit = new Set<number>();
  for (let i = 0; i < branches.length; i++) {
    for (let j = i + 1; j < branches.length; j++) {
      const a = branches[i];
      const b = branches[j];
      if (LUC_XUNG.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) {
        hit.add(a);
        hit.add(b);
      }
    }
  }
  return hit;
}

function buildPillarFixed(
  key: string,
  label: string,
  can: number,
  chi: number,
  dmCan: number,
  root: StemRootInfo,
  hourGateLabel?: string,
  danThau?: boolean
): PillarInfo {
  return {
    key,
    label,
    can,
    chi,
    canTenGod: key === "P3" ? ("Nhật Chủ" as TenGod) : tenGodOf(dmCan, can),
    chiTenGod: tenGodOfBranch(dmCan, chi),
    root,
    vaultTag: VAULT_TAG[chi],
    noiTru: noiTruRelation(can, chi),
    hourGateLabel,
    danThau,
  };
}

function exposureStatus(
  can: number,
  natalStems: number[],
  boTruGio: boolean
): HiddenExposure["status"] {
  if (natalStems.includes(can)) return "ĐãThấu";
  if (boTruGio) return "ChưaThấuTrên3Trụ";
  return "PhụcTàng";
}

function buildHiddenExposures(
  pillars: Array<{ key: string; chi: number }>,
  natalStems: number[],
  dmCan: number,
  boTruGio: boolean
): Record<string, HiddenExposure[]> {
  const out: Record<string, HiddenExposure[]> = {};
  for (const p of pillars) {
    out[p.key] = HIDDEN_STEMS[p.chi].map((h) => ({
      can: h.can,
      role: h.role,
      status: exposureStatus(h.can, natalStems, boTruGio),
      tenGod: tenGodOf(dmCan, h.can),
    }));
  }
  return out;
}

function countSupport(
  dmCan: number,
  natalStems: number[],
  natalBranches: number[]
): number {
  let n = 0;
  for (const c of natalStems) {
    const tg = tenGodOf(dmCan, c);
    if (tg === "Chính Ấn" || tg === "Kiêu Thần" || tg === "Tỷ Kiên" || tg === "Kiếp Tài") {
      n++;
    }
  }
  for (const ch of natalBranches) {
    const tg = tenGodOfBranch(dmCan, ch);
    if (tg === "Chính Ấn" || tg === "Kiêu Thần" || tg === "Tỷ Kiên" || tg === "Kiếp Tài") {
      n++;
    }
  }
  return n;
}

function nguHopPartner(can: number): { partner: number; element: Element } | null {
  for (const [a, b, el] of NGU_HOP) {
    if (a === can) return { partner: b, element: el };
    if (b === can) return { partner: a, element: el };
  }
  return null;
}

export function evaluateDayMasterHopHoa(
  stems: number[], // [P1,P2,P3,P4?]
  branches: number[],
  stemRoots: StemRootInfo[],
  pillarKeys: string[]
): string {
  const dm = stems[2];
  const hop = nguHopPartner(dm);
  if (!hop) return "KHÔNG_CÓ_CAN_HỢP_TĨNH";

  const positions = stems
    .map((c, i) => (c === hop.partner ? pillarKeys[i] : null))
    .filter((x): x is string => !!x);

  if (positions.length === 0) return "KHÔNG_CÓ_CAN_HỢP_TĨNH";

  const countDm = stems.filter((c) => c === dm).length;
  const countPartner = stems.filter((c) => c === hop.partner).length;
  if (countDm >= 2 || countPartner >= 2) return "TRANH_HỢP_BẤT_HÓA";

  const adjacent = positions.some((p) => p === "P2" || p === "P4");
  if (!adjacent) {
    if (positions.includes("P1")) return "CÁCH_NGÔI_BẤT_HÓA";
    return "KHÔNG_CÓ_CAN_HỢP_TĨNH";
  }

  // Gate 2
  const dmRoot = stemRoots[2];
  const adjSealRooted = [1, 3].some((idx) => {
    if (idx >= stems.length) return false;
    const tg = tenGodOf(dm, stems[idx]);
    if (tg !== "Chính Ấn" && tg !== "Kiêu Thần") return false;
    return stemRoots[idx]?.rootCount >= 1;
  });
  if (!(dmRoot.banTrungCount === 0 && !adjSealRooted)) {
    return "HỢP_BÁN_BẤT_HÓA";
  }

  // Gate 3 — month command
  const monthChi = branches[1];
  const monthEl = CHI_ELEMENT[monthChi];
  const transformed = hop.element;
  const monthMatches = monthEl === transformed;
  const monthBirths =
    births(monthEl, transformed) &&
    !(transformed === "Kim" && (monthChi === 8 || monthChi === 11));
  const stemExposesTransformed = stems.some(
    (c) => CAN_ELEMENT[c] === transformed
  );
  if (!(monthMatches || (monthBirths && stemExposesTransformed))) {
    return "HỢP_BÁN_BẤT_HÓA";
  }

  // Gate 4 — month unbroken by lục xung
  const lucXung = collectNatalLucXung(branches);
  if (lucXung.has(monthChi)) {
    const earthEarth =
      transformed === "Thổ" && CHI_ELEMENT[monthChi] === "Thổ";
    if (!earthEarth) return "HỢP_BÁN_BẤT_HÓA";
  }
  if (stems.length < 4) {
    return `NGHI_HÓA_KHÍ_${transformed.toUpperCase()}_(KHUYẾT_GIỜ_SINH)`;
  }

  if (dmRoot.hasDuOnly || dmRoot.rootCount > 0) {
    // minor Dư root remains → giả hóa
    if (dmRoot.hasDuOnly || (dmRoot.rootCount > 0 && dmRoot.banTrungCount === 0)) {
      return `GIẢ_HÓA_KHÍ_${transformed.toUpperCase()}`;
    }
  }
  // Gate 2 already requires 0 Ban/Trung — if any Dư remains it's giả
  if (dmRoot.rootCount > 0) return `GIẢ_HÓA_KHÍ_${transformed.toUpperCase()}`;
  return `CHÂN_HÓA_KHÍ_${transformed.toUpperCase()}`;
}

interface ScanPillar {
  key: string;
  can: number;
  chi: number;
  dynamic?: boolean;
}

function hasAll(set: Set<number>, arr: number[]): boolean {
  return arr.every((x) => set.has(x));
}

const BRANCH_KIND_PRIORITY: Record<string, number> = {
  "Tam Hội": 1,
  "Tam Hợp": 2,
  "Lục Xung": 3,
  "Tam Hình": 4,
  "Nhị Hình": 5,
  "Tự Hình": 6,
  "Lục Hợp": 7,
  "Bán hợp": 8,
  "Củng hợp": 9,
  "Tương Hại": 10,
  "Tương Phá": 11,
};

export function scanInteractions(
  pillars: ScanPillar[],
  options: {
    dynamicOnly?: boolean;
    monthChi?: number;
    natalStems?: number[];
    dmHopHoaVerdict?: string;
  } = {}
): { stems: InteractionHit[]; branches: InteractionHit[] } {
  const stems: InteractionHit[] = [];
  const branches: InteractionHit[] = [];
  const {
    dynamicOnly = false,
    monthChi,
    natalStems = [],
    dmHopHoaVerdict,
  } = options;

  const usable = pillars;
  const involvesDynamic = (keys: string[]) =>
    !dynamicOnly || keys.some((k) => usable.find((p) => p.key === k)?.dynamic);

  // Stem Ngũ Hợp / Xung / Khắc
  for (let i = 0; i < usable.length; i++) {
    for (let j = i + 1; j < usable.length; j++) {
      const a = usable[i];
      const b = usable[j];
      const keys = [a.key, b.key];
      if (!involvesDynamic(keys)) continue;

      for (const [x, y, el] of NGU_HOP) {
        if (
          (a.can === x && b.can === y) ||
          (a.can === y && b.can === x)
        ) {
          const allCans = usable.map((p) => p.can);
          const conflict =
            allCans.filter((c) => c === a.can).length >= 2 ||
            allCans.filter((c) => c === b.can).length >= 2;
          const staticPair = !dynamicOnly && !a.dynamic && !b.dynamic;
          let verdict: string;
          if (
            staticPair &&
            (a.key === "P3" || b.key === "P3") &&
            dmHopHoaVerdict
          ) {
            verdict = `[${dmHopHoaVerdict}]`;
          } else if (conflict) {
            verdict = `[TRANH_HỢP_BẤT_HÓA]`;
          } else if (!a.dynamic && !b.dynamic && Math.abs(i - j) > 1) {
            verdict = `[CÁCH_NGÔI_BẤT_HÓA]`;
          } else if (dynamicOnly || a.dynamic || b.dynamic) {
            verdict = `[HỢP_ĐỘNG_BÁN/DẪN_KHÍ]`;
          } else {
            const exposed = natalStems.some((c) => CAN_ELEMENT[c] === el);
            const monthSupports =
              monthChi !== undefined &&
              (CHI_ELEMENT[monthChi] === el ||
                (births(CHI_ELEMENT[monthChi], el) &&
                  !(el === "Kim" && (monthChi === 8 || monthChi === 11))));
            verdict =
              monthSupports && exposed
                ? `[ĐỦ_KHÍ_TRỢ_HÓA_${el.toUpperCase()}]`
                : `[HỢP_BÁN_BẤT_HÓA]`;
          }
          stems.push({
            kind: "Ngũ Hợp",
            text: `${canName(a.can)}-${canName(b.can)}(${a.key}/${b.key}) ${verdict}`,
            pillars: keys,
          });
        }
      }

      for (const [x, y] of THIEN_CAN_XUNG) {
        if ((a.can === x && b.can === y) || (a.can === y && b.can === x)) {
          stems.push({
            kind: "Thiên Can Xung",
            text: `${canName(a.can)} xung ${canName(b.can)} (${a.key}/${b.key})`,
            pillars: keys,
          });
        }
      }

      for (const [x, y] of THIEN_CAN_KHAC) {
        if (a.can === x && b.can === y) {
          stems.push({
            kind: "Thiên Can Khắc",
            text: `${canName(a.can)} khắc ${canName(b.can)} (${a.key}/${b.key})`,
            pillars: keys,
          });
        } else if (b.can === x && a.can === y) {
          stems.push({
            kind: "Thiên Can Khắc",
            text: `${canName(b.can)} khắc ${canName(a.can)} (${b.key}/${a.key})`,
            pillars: keys,
          });
        }
      }
    }
  }

  const chiSet = new Set(usable.map((p) => p.chi));
  const chiToKeys = new Map<number, string[]>();
  for (const p of usable) {
    const arr = chiToKeys.get(p.chi) ?? [];
    arr.push(p.key);
    chiToKeys.set(p.chi, arr);
  }

  const pushBranch = (kind: string, text: string, chis: number[]) => {
    const keys = chis.flatMap((c) => chiToKeys.get(c) ?? []);
    if (!involvesDynamic(keys)) return;
    branches.push({ kind, text, pillars: keys });
  };
  const keysOf = (chis: number[]) =>
    chis.flatMap((c) => chiToKeys.get(c) ?? []).join("/");

  for (const [a, b, c, el] of TAM_HOI) {
    if (hasAll(chiSet, [a, b, c])) {
      pushBranch(
        "Tam Hội",
        `Tam Hội ${chiName(a)}-${chiName(b)}-${chiName(c)} (${el}) (${keysOf([a, b, c])})`,
        [a, b, c]
      );
    }
  }
  for (const [a, b, c, el] of TAM_HOP) {
    if (hasAll(chiSet, [a, b, c])) {
      pushBranch(
        "Tam Hợp",
        `Tam Hợp ${chiName(a)}-${chiName(b)}-${chiName(c)} (${el}) (${keysOf([a, b, c])})`,
        [a, b, c]
      );
    }
  }

  // Tam Hình — ONLY full 3-branch sets (no "Bán Tam Hình").
  for (const th of TAM_HINH) {
    const [a, b, c] = th.branches;
    if (hasAll(chiSet, [a, b, c])) {
      pushBranch(
        "Tam Hình",
        `${chiName(a)}-${chiName(b)}-${chiName(c)}: ${th.label} (${keysOf([a, b, c])})`,
        [a, b, c]
      );
    }
  }

  const fullTamHinhVoAn = hasAll(chiSet, [3, 6, 9]);

  for (let i = 0; i < usable.length; i++) {
    for (let j = i + 1; j < usable.length; j++) {
      const a = usable[i];
      const b = usable[j];
      const keys = [a.key, b.key];
      if (!involvesDynamic(keys)) continue;

      // Tự Hình (same self-punishing branch in two pillars)
      if (a.chi === b.chi && TU_HINH.has(a.chi)) {
        branches.push({
          kind: "Tự Hình",
          text: `Tự Hình ${chiName(a.chi)}-${chiName(b.chi)} (${a.key}/${b.key})`,
          pillars: keys,
        });
      }

      // Bán hợp / Củng hợp (2 of a Tam Hợp triad, only when triad incomplete)
      if (a.chi !== b.chi) {
        for (const [x, y, z, el] of TAM_HOP) {
          const triad = [x, y, z];
          if (hasAll(chiSet, triad)) continue;
          if (!triad.includes(a.chi) || !triad.includes(b.chi)) continue;
          const hasCardinal = CARDINAL_CHI.has(a.chi) || CARDINAL_CHI.has(b.chi);
          const kind = hasCardinal ? "Bán hợp" : "Củng hợp";
          branches.push({
            kind,
            text: `${kind} ${chiName(a.chi)}-${chiName(b.chi)} (${el}) (${a.key}/${b.key})`,
            pillars: keys,
          });
        }
      }

      for (const [x, y, el] of LUC_HOP) {
        if ((a.chi === x && b.chi === y) || (a.chi === y && b.chi === x)) {
          const isTyThan =
            (a.chi === 6 && b.chi === 9) || (a.chi === 9 && b.chi === 6);
          const branchContended =
            usable.filter((p) => p.chi === a.chi).length >= 2 ||
            usable.filter((p) => p.chi === b.chi).length >= 2;
          const isStaticPair = !dynamicOnly && !a.dynamic && !b.dynamic;
          const isStaticSeparated = isStaticPair && Math.abs(i - j) > 1;
          // Ngọ-Mùi (7-8) supports Hỏa or Thổ transformation when month & exposed stem match
          const candidateElements: Element[] =
            sortedPairKey(a.chi, b.chi) === "7-8" ? ["Hỏa", "Thổ"] : [el];
          const matchedTransformEl =
            isStaticPair && !isStaticSeparated && monthChi !== undefined
              ? candidateElements.find(
                  (cand) =>
                    CHI_ELEMENT[monthChi] === cand &&
                    natalStems.some((c) => CAN_ELEMENT[c] === cand)
                )
              : undefined;
          let verdict: string;
          if (fullTamHinhVoAn && isTyThan) {
            verdict = "[Tam Hình Vô Ân lấn át Lục Hợp]";
          } else if (branchContended) {
            verdict = "[TRANH_HỢP_BẤT_HÓA]";
          } else if (isStaticSeparated) {
            verdict = "[CÁCH_NGÔI_BẤT_HÓA]";
          } else if (matchedTransformEl) {
            verdict = `[HỢP_HÓA_${matchedTransformEl.toUpperCase()}]`;
          } else {
            verdict = "[LỤC_HỢP_BÁN_BẤT_HÓA]";
          }
          branches.push({
            kind: "Lục Hợp",
            text: `${chiName(a.chi)}-${chiName(b.chi)} (${a.key}/${b.key}) ${verdict}`,
            pillars: keys,
          });
        }
      }

      for (const [x, y] of LUC_XUNG) {
        if ((a.chi === x && b.chi === y) || (a.chi === y && b.chi === x)) {
          let extra = "";
          const sk = sortedPairKey(a.chi, b.chi);
          if (sk === "5-11" || sk === "2-8") extra = " [XUNG_KHAI_MỘ_KHỐ]";
          branches.push({
            kind: "Lục Xung",
            text: `${chiName(a.chi)} xung ${chiName(b.chi)} (${a.key}/${b.key})${extra}`,
            pillars: keys,
          });
        }
      }

      for (const [x, y] of TUONG_HAI) {
        if ((a.chi === x && b.chi === y) || (a.chi === y && b.chi === x)) {
          branches.push({
            kind: "Tương Hại",
            text: `${chiName(a.chi)} hại ${chiName(b.chi)} (${a.key}/${b.key})`,
            pillars: keys,
          });
        }
      }

      for (const [x, y] of TUONG_PHA) {
        if ((a.chi === x && b.chi === y) || (a.chi === y && b.chi === x)) {
          branches.push({
            kind: "Tương Phá",
            text: `${chiName(a.chi)} phá ${chiName(b.chi)} (${a.key}/${b.key})`,
            pillars: keys,
          });
        }
      }

      if (
        (a.chi === NHI_HINH[0] && b.chi === NHI_HINH[1]) ||
        (a.chi === NHI_HINH[1] && b.chi === NHI_HINH[0])
      ) {
        branches.push({
          kind: "Nhị Hình",
          text: `Nhị Hình ${chiName(a.chi)}-${chiName(b.chi)} (${a.key}/${b.key})`,
          pillars: keys,
        });
      }
    }
  }

  branches.sort(
    (x, y) =>
      (BRANCH_KIND_PRIORITY[x.kind] ?? 99) -
      (BRANCH_KIND_PRIORITY[y.kind] ?? 99)
  );

  return { stems, branches };
}

function summarizeDecadeImpact(
  decade: { can: number; chi: number },
  natal: ScanPillar[]
): string {
  const mixed: ScanPillar[] = [
    ...natal,
    { key: "ĐV", can: decade.can, chi: decade.chi, dynamic: true },
  ];
  const { stems, branches } = scanInteractions(mixed, { dynamicOnly: true });
  // III.1 must keep ALL stem + branch hits (no truncation) so Lục Xung / Tam Hợp stay visible.
  const parts = [...stems, ...branches].map((x) => x.text);
  return parts.length ? parts.join("; ") : "không xung hợp nổi bật";
}

function unexposedNatalHidden(
  exposures: Record<string, HiddenExposure[]>
): Set<number> {
  const s = new Set<number>();
  for (const list of Object.values(exposures)) {
    for (const h of list) {
      if (h.status !== "ĐãThấu") s.add(h.can);
    }
  }
  return s;
}

function makeDynamicPillar(
  key: string,
  label: string,
  can: number,
  chi: number,
  dmCan: number,
  natalBranches: number[],
  natalStems: number[],
  pillarKeys: string[],
  lucXung: Set<number>,
  unexposed: Set<number>,
  hourGateLabel?: string
): PillarInfo {
  const root = analyzeStemRoots(can, natalBranches, natalStems, pillarKeys, lucXung);
  return buildPillarFixed(
    key,
    label,
    can,
    chi,
    dmCan,
    root,
    hourGateLabel,
    unexposed.has(can)
  );
}

/**
 * Resolve the Đại Vận covering `targetYear`.
 * - Before the first decade starts → undefined (never falls back to decade 1).
 * - Beyond decade 9 → computed dynamically (same stepping rule).
 */
export function resolveDecadeForYear(
  targetYear: number,
  ctx: {
    yearStartDecade: number;
    decades: DecadePillar[];
    canThang: number;
    chiThang: number;
    direction: number;
    natal: ScanPillar[];
    sysYear?: number;
  }
): DecadePillar | undefined {
  const { yearStartDecade, decades, canThang, chiThang, direction } = ctx;
  if (targetYear < yearStartDecade) return undefined;
  const idx = Math.floor((targetYear - yearStartDecade) / 10) + 1;
  if (idx <= 9) return decades[idx - 1];
  const can = stepStem(canThang, direction * idx);
  const chi = stepBranch(chiThang, direction * idx);
  const yearStart = yearStartDecade + (idx - 1) * 10;
  const yearEnd = yearStart + 9;
  return {
    index: idx,
    can,
    chi,
    yearStart,
    yearEnd,
    isCurrent:
      ctx.sysYear !== undefined &&
      ctx.sysYear >= yearStart &&
      ctx.sysYear <= yearEnd,
    interactionsSummary: summarizeDecadeImpact({ can, chi }, ctx.natal),
  };
}

export function computeChartV2(
  raw: BaziV2QueryInput,
  slices?: DynamicSliceInput[]
): BaziChartV2 {
  // Allow empty hoTen (UI often submits blank); never invent a personal fallback name.
  const hoTen = typeof raw.hoTen === "string" ? raw.hoTen : "";
  if (
    raw.ngaySinh == null ||
    raw.thangSinh == null ||
    raw.namSinh == null
  ) {
    throw new Error("ngaySinh, thangSinh, namSinh are required");
  }

  const timeZone = raw.timeZone ?? 7;
  const phutSinh = raw.phutSinh ?? 30;
  const boTruGio = raw.boTruGio;
  const birthClockHour = boTruGio ? 12 : (raw.gioSinh as number);
  if (!boTruGio && raw.gioSinh === undefined) {
    throw new Error("gioSinh is required when boTruGio is false");
  }

  let solarD = raw.ngaySinh;
  let solarM = raw.thangSinh;
  let solarY = raw.namSinh;
  if (raw.duongLich === false) {
    const s = lunarToSolar(raw.ngaySinh, raw.thangSinh, raw.namSinh);
    solarD = s.d;
    solarM = s.m;
    solarY = s.y;
  }

  const ym = resolveSolarBaziYearMonth(
    solarY,
    solarM,
    solarD,
    birthClockHour,
    phutSinh,
    timeZone
  );
  const { canNam, chiNam, canThang, chiThang, currentJie, nextJie, birthJdUtc } =
    ym;

  const jd = jdFromDate(solarD, solarM, solarY);
  const canNgay = ((jd + 9) % 10) + 1;
  const chiNgay = ((jd + 1) % 12) + 1;

  let boundaryNote: string | undefined;
  if (boTruGio) {
    for (const jie of [currentJie, nextJie]) {
      const local = ymdFromJdUtc(jie.jdUtc, timeZone);
      if (
        local.year === solarY &&
        local.month === solarM &&
        local.day === solarD
      ) {
        boundaryNote = formatTermLocal(jie, timeZone);
        break;
      }
    }
  }

  const natalBranchesBase = [chiNam, chiThang, chiNgay];
  const natalStemsBase = [canNam, canThang, canNgay];
  let canGio: number | undefined;
  let chiGio: number | undefined;
  let hourLabel: string | undefined;
  if (!boTruGio) {
    const hp = resolveHourPillar(canNgay, raw.gioSinh as number);
    canGio = hp.canGio;
    chiGio = hp.chiGio;
    hourLabel = hp.label;
    natalStemsBase.push(canGio);
    natalBranchesBase.push(chiGio);
  }

  const pillarKeys = boTruGio ? ["P1", "P2", "P3"] : ["P1", "P2", "P3", "P4"];
  const lucXung = collectNatalLucXung(natalBranchesBase);
  const roots = natalStemsBase.map((stem) =>
    analyzeStemRoots(stem, natalBranchesBase, natalStemsBase, pillarKeys, lucXung)
  );

  const dmCan = canNgay;
  const p1 = buildPillarFixed(
    "P1",
    "Trụ Năm",
    canNam,
    chiNam,
    dmCan,
    roots[0]
  );
  const p2 = buildPillarFixed(
    "P2",
    "Trụ Tháng",
    canThang,
    chiThang,
    dmCan,
    roots[1]
  );
  const p3 = buildPillarFixed(
    "P3",
    "Trụ Ngày",
    canNgay,
    chiNgay,
    dmCan,
    roots[2]
  );
  const p4 =
    canGio !== undefined && chiGio !== undefined
      ? buildPillarFixed(
          "P4",
          "Trụ Giờ",
          canGio,
          chiGio,
          dmCan,
          roots[3],
          hourLabel
        )
      : undefined;

  const natalPillars = [p1, p2, p3, ...(p4 ? [p4] : [])];
  const hiddenExposures = buildHiddenExposures(
    natalPillars.map((p) => ({ key: p.key, chi: p.chi })),
    natalStemsBase,
    dmCan,
    boTruGio
  );

  // Nền tải: count Ấn/Tỷ only on P1/P2/P4 stems — NEVER count P3_Can as Tỷ Kiên.
  const supportStems = boTruGio
    ? [canNam, canThang]
    : [canNam, canThang, canGio as number];
  const support = countSupport(dmCan, supportStems, natalBranchesBase);
  const nenTai =
    support >= 2 ? "ĐÃ_ĐỦ_NỀN_TẢI_TÀI" : "NỀN_TẢI_MỎNG";

  const hopHoaVerdict = evaluateDayMasterHopHoa(
    natalStemsBase,
    natalBranchesBase,
    roots,
    pillarKeys
  );

  const natalScan: ScanPillar[] = natalPillars.map((p) => ({
    key: p.key,
    can: p.can,
    chi: p.chi,
  }));
  const staticIx = scanInteractions(natalScan, {
    monthChi: chiThang,
    natalStems: natalStemsBase,
    dmHopHoaVerdict: hopHoaVerdict,
  });

  // Đại vận
  const amDuongNam = canNam % 2 === 1 ? 1 : -1;
  const genderSign = raw.gioiTinh === 1 ? 1 : -1;
  const direction = amDuongNam * genderSign;
  const diffDays =
    direction === 1
      ? nextJie.jdUtc - birthJdUtc
      : birthJdUtc - currentJie.jdUtc;
  const ageStartDecade = Math.max(1, Math.round(Math.max(0, diffDays) / 3));
  const yearStartDecade = solarY + ageStartDecade;

  // System clock VN
  const now = new Date();
  const vn = new Date(now.getTime() + 7 * 3600 * 1000);
  const sysClock = {
    day: vn.getUTCDate(),
    month: vn.getUTCMonth() + 1,
    year: vn.getUTCFullYear(),
  };
  const ageAtSys = sysClock.year - solarY;

  const decades: DecadePillar[] = [];
  for (let index = 1; index <= 9; index++) {
    const can = stepStem(canThang, direction * index);
    const chi = stepBranch(chiThang, direction * index);
    const yearStart = yearStartDecade + (index - 1) * 10;
    const yearEnd = yearStart + 9;
    const isCurrent =
      sysClock.year >= yearStart && sysClock.year <= yearEnd;
    decades.push({
      index,
      can,
      chi,
      yearStart,
      yearEnd,
      isCurrent,
      interactionsSummary: summarizeDecadeImpact({ can, chi }, natalScan),
    });
  }

  const decadeCtx = {
    yearStartDecade,
    decades,
    canThang,
    chiThang,
    direction,
    natal: natalScan,
    sysYear: sysClock.year,
  };
  const currentDecade = resolveDecadeForYear(sysClock.year, decadeCtx);

  const tieuVanList: AnnualPillar[] = [];
  if (currentDecade) {
    for (let y = currentDecade.yearStart; y <= currentDecade.yearEnd; y++) {
      // mid-year Solar BaZi year
      const mid = resolveSolarBaziYearMonth(y, 6, 15, 12, 30, timeZone);
      tieuVanList.push({
        year: y,
        can: mid.canNam,
        chi: mid.chiNam,
      });
    }
  }

  const unexposed = unexposedNatalHidden(hiddenExposures);

  /** 10-to-20-year Multi-Decade & Annual Horizon Scan (decade slice with startYear..endYear). */
  const buildHorizonSlice = (
    yStart: number,
    yEnd: number
  ): DynamicSliceResult => {
    const groups: HorizonDecadeGroup[] = [];
    for (let y = yStart; y <= yEnd; y++) {
      const dec = resolveDecadeForYear(y, decadeCtx);
      const groupKey = dec ? dec.index : 0;
      const last = groups[groups.length - 1];
      let group: HorizonDecadeGroup;
      if (last && (last.dec ? last.dec.index : 0) === groupKey) {
        group = last;
        group.subEnd = y;
      } else {
        group = { dec, subStart: y, subEnd: y, years: [] };
        groups.push(group);
      }

      const mid = resolveSolarBaziYearMonth(y, 6, 15, 12, 30, timeZone);
      const scan = scanInteractions(
        [
          ...natalScan,
          ...(dec
            ? [{ key: "ĐV", can: dec.can, chi: dec.chi, dynamic: true }]
            : []),
          { key: "LN", can: mid.canNam, chi: mid.chiNam, dynamic: true },
        ],
        { dynamicOnly: true, monthChi: chiThang, natalStems: natalStemsBase }
      );
      const hits = [...scan.stems, ...scan.branches]
        .filter((h) => h.pillars.includes("LN"))
        .map((h) => h.text);
      group.years.push({
        year: y,
        can: mid.canNam,
        chi: mid.chiNam,
        canTenGod: tenGodOf(dmCan, mid.canNam),
        chiTenGod: tenGodOfBranch(dmCan, mid.chiNam),
        danThau: unexposed.has(mid.canNam),
        hits,
      });
    }
    return {
      label: `Quét Vận Trình ${yStart} - ${yEnd}`,
      horizonScan: groups,
      stemInteractions: [],
      branchInteractions: [],
    };
  };

  const buildSlice = (rawSlice: DynamicSliceInput): DynamicSliceResult => {
    const slice = normalizeDynamicSlice(rawSlice);
    const isSliceDecadeOnly = Boolean(raw.onlyDecade || slice.onlyDecade);

    if (
      isSliceDecadeOnly &&
      slice.namXemDaiVan !== undefined &&
      slice.horizonEndYear !== undefined
    ) {
      return buildHorizonSlice(slice.namXemDaiVan, slice.horizonEndYear);
    }

    const namDV = slice.namXemDaiVan ?? slice.namXemTieuVan;
    const namTV = isSliceDecadeOnly ? undefined : slice.namXemTieuVan;
    const parts: string[] = [];
    if (namDV) parts.push(`ĐV ${namDV}`);
    if (namTV) parts.push(`LN ${namTV}`);
    if (slice.thangLuuNguyet) parts.push(`Thg ${slice.thangLuuNguyet}`);
    if (slice.ngayLuuNhat) parts.push(`Ng ${slice.ngayLuuNhat}`);
    if (slice.gioThoiVan !== undefined) {
      parts.push(`Khung ${formatDynamicHourRange(slice.gioThoiVan)}`);
    }
    const label = parts.join(" / ") || "Hiện tại";

    let daiVanPillar: PillarInfo | undefined;
    if (namDV !== undefined) {
      const dec = resolveDecadeForYear(namDV, decadeCtx);
      if (dec) {
        daiVanPillar = makeDynamicPillar(
          "3.1",
          "Trụ Đại Vận",
          dec.can,
          dec.chi,
          dmCan,
          natalBranchesBase,
          natalStemsBase,
          pillarKeys,
          lucXung,
          unexposed
        );
      }
    }

    let tieuVan: PillarInfo | undefined;
    let nguyetVan: PillarInfo | undefined;
    let nhatVan: PillarInfo | undefined;
    let thoiVan: PillarInfo | undefined;

    if (!isSliceDecadeOnly && namTV !== undefined) {
      if (slice.thangLuuNguyet == null && slice.ngayLuuNhat == null) {
        const mid = resolveSolarBaziYearMonth(namTV, 6, 15, 12, 30, timeZone);
        tieuVan = makeDynamicPillar(
          "3.2",
          "Trụ Tiểu Vận/Lưu Niên",
          mid.canNam,
          mid.chiNam,
          dmCan,
          natalBranchesBase,
          natalStemsBase,
          pillarKeys,
          lucXung,
          unexposed
        );
      } else {
        let y = namTV;
        let m = slice.thangLuuNguyet!;
        let d = slice.ngayLuuNhat ?? 15;
        if (
          raw.duongLich === false &&
          !slice.solarCalendar &&
          slice.ngayLuuNhat != null &&
          slice.thangLuuNguyet != null
        ) {
          const sol = lunarToSolar(
            slice.ngayLuuNhat,
            slice.thangLuuNguyet,
            namTV
          );
          y = sol.y;
          m = sol.m;
          d = sol.d;
        }
        const h = slice.gioThoiVan ?? 12;
        const resolved = resolveSolarBaziYearMonth(
          y,
          m,
          d,
          h,
          30,
          timeZone
        );
        tieuVan = makeDynamicPillar(
          "3.2",
          "Trụ Tiểu Vận/Lưu Niên",
          resolved.canNam,
          resolved.chiNam,
          dmCan,
          natalBranchesBase,
          natalStemsBase,
          pillarKeys,
          lucXung,
          unexposed
        );
        nguyetVan = makeDynamicPillar(
          "3.3",
          "Trụ Nguyệt Vận",
          resolved.canThang,
          resolved.chiThang,
          dmCan,
          natalBranchesBase,
          natalStemsBase,
          pillarKeys,
          lucXung,
          unexposed
        );

        if (slice.ngayLuuNhat != null && slice.thangLuuNguyet != null) {
          const jdn = jdFromDate(d, m, y);
          const canN = ((jdn + 9) % 10) + 1;
          const chiN = ((jdn + 1) % 12) + 1;
          nhatVan = makeDynamicPillar(
            "3.4",
            "Trụ Nhật Vận",
            canN,
            chiN,
            dmCan,
            natalBranchesBase,
            natalStemsBase,
            pillarKeys,
            lucXung,
            unexposed
          );
          if (slice.gioThoiVan !== undefined) {
            const hp = resolveHourPillar(canN, slice.gioThoiVan);
            thoiVan = makeDynamicPillar(
              "3.5",
              "Trụ Thời Vận",
              hp.canGio,
              hp.chiGio,
              dmCan,
              natalBranchesBase,
              natalStemsBase,
              pillarKeys,
              lucXung,
              unexposed,
              formatDynamicHourRange(slice.gioThoiVan)
            );
          }
        }
      }
    }

    const dynPillars: ScanPillar[] = [];
    if (daiVanPillar)
      dynPillars.push({
        key: "Đại vận",
        can: daiVanPillar.can,
        chi: daiVanPillar.chi,
        dynamic: true,
      });
    if (tieuVan)
      dynPillars.push({
        key: "Lưu niên",
        can: tieuVan.can,
        chi: tieuVan.chi,
        dynamic: true,
      });
    if (nguyetVan)
      dynPillars.push({
        key: "Nguyệt vận",
        can: nguyetVan.can,
        chi: nguyetVan.chi,
        dynamic: true,
      });
    if (nhatVan)
      dynPillars.push({
        key: "Nhật vận",
        can: nhatVan.can,
        chi: nhatVan.chi,
        dynamic: true,
      });
    if (thoiVan)
      dynPillars.push({
        key: "Thời vận",
        can: thoiVan.can,
        chi: thoiVan.chi,
        dynamic: true,
      });

    const mixed = [...natalScan, ...dynPillars];
    const ix = scanInteractions(mixed, {
      dynamicOnly: true,
      monthChi: chiThang,
      natalStems: natalStemsBase,
    });

    return {
      label,
      daiVan: daiVanPillar,
      tieuVan,
      nguyetVan,
      nhatVan,
      thoiVan,
      stemInteractions: ix.stems,
      branchInteractions: ix.branches,
    };
  };

  const isDecadeOnly = Boolean(
    raw.onlyDecade ||
      (raw.namXemDaiVan !== undefined && raw.namXemTieuVan === undefined)
  );
  const effectiveSlices: DynamicSliceInput[] =
    slices && slices.length
      ? slices
      : [
          {
            namXemDaiVan: raw.namXemDaiVan ?? raw.namXemTieuVan ?? sysClock.year,
            namXemTieuVan: isDecadeOnly
              ? undefined
              : (raw.namXemTieuVan ?? sysClock.year),
            ...(isDecadeOnly
              ? {}
              : {
                  thangLuuNguyet: raw.thangLuuNguyet,
                  ngayLuuNhat: raw.ngayLuuNhat,
                  gioThoiVan: raw.gioThoiVan,
                }),
          },
        ];

  const dynamicSlices = effectiveSlices.map(buildSlice);

  return {
    input: { ...raw, hoTen, timeZone, phutSinh },
    solarD,
    solarM,
    solarY,
    birthJdUtc,
    sysClock,
    ageAtSys,
    hourGate: boTruGio ? "MISSING_6_CHARS" : "FULL_8_CHARS",
    boundaryNote,
    p1,
    p2,
    p3,
    p4,
    natalStems: natalStemsBase,
    natalBranches: natalBranchesBase,
    hiddenExposures,
    dmRoot: roots[2],
    nenTai,
    hopHoaVerdict,
    staticStemInteractions: staticIx.stems,
    staticBranchInteractions: staticIx.branches,
    ageStartDecade,
    yearStartDecade,
    decades,
    currentDecade,
    tieuVanList,
    dynamicSlices,
  };
}

export function queryInputFromProfile(
  profile: BatchProfileInput,
  slice?: DynamicSliceInput
): BaziV2QueryInput {
  const gioiTinh = normalizeGioiTinh(profile.gioiTinh);
  const ngaySinh = parseOptionalInt(profile.ngaySinh);
  const thangSinh = parseOptionalInt(profile.thangSinh);
  const namSinh = parseOptionalInt(profile.namSinh);
  if (ngaySinh === undefined || thangSinh === undefined || namSinh === undefined) {
    throw new Error("ngaySinh, thangSinh, namSinh are required");
  }
  const gioSinh = parseOptionalInt(profile.gioSinh); // null -> undefined (never 0)
  const phutSinh = parseOptionalInt(profile.phutSinh);
  const boTruGio = parseBoTruGio(profile.boTruGio, gioSinh); // null -> MISSING_6_CHARS; 0 -> FULL_8_CHARS
  const isLunar =
    profile.amLich === true ||
    (typeof profile.amLich === "string" &&
      ["on", "true", "1"].includes(profile.amLich.toLowerCase()));
  const duongLich = isLunar ? false : profile.duongLich !== false;
  const ns = slice ? normalizeDynamicSlice(slice) : undefined;
  return {
    hoTen: typeof profile.hoTen === "string" ? profile.hoTen : "",
    ngaySinh,
    thangSinh,
    namSinh,
    gioSinh,
    phutSinh,
    gioiTinh,
    duongLich,
    boTruGio,
    timeZone: parseOptionalInt(profile.timeZone) ?? 7,
    namXemDaiVan: ns?.namXemDaiVan,
    namXemTieuVan: ns?.namXemTieuVan,
    thangLuuNguyet: ns?.thangLuuNguyet,
    ngayLuuNhat: ns?.ngayLuuNhat,
    gioThoiVan: ns?.gioThoiVan,
  };
}
