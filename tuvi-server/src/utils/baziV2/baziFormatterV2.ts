/**
 * Compact AGI Profile V2 text renderer (single + multi-slice batch).
 */

import {
  CAN_ELEMENT,
  HIDDEN_STEMS,
  canName,
  chiName,
  tenGodOf,
  tenGodOfBranch,
} from "./baziDictionary";
import {
  BatchBaziRequestBody,
  BatchProfileInput,
  BaziChartV2,
  BaziV2QueryInput,
  computeChartV2,
  DynamicSliceInput,
  DynamicSliceResult,
  HiddenExposure,
  InteractionHit,
  PillarInfo,
  queryInputFromProfile,
  scanInteractions,
} from "./baziEngineV2";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function sysClockLine(c: { day: number; month: number; year: number }): string {
  return `[SYS_CLOCK: ${pad2(c.day)}/${pad2(c.month)}/${c.year}]`;
}

function profileTag(chart: BaziChartV2): string {
  const gender = chart.input.gioiTinh === 1 ? "Mr." : "Ms.";
  return `${gender}${chart.input.hoTen}-${chart.input.namSinh}`;
}

function formatHidden(
  list: HiddenExposure[] | undefined,
  danThau?: boolean
): string {
  if (!list || !list.length) return "";
  const parts = list.map(
    (h) => `${canName(h.can)}(${h.role}:${h.tenGod}-${h.status})`
  );
  const dan = danThau ? " [DẫnThấu_TàngCan_Gốc]" : "";
  return ` [Tàng: ${parts.join(", ")}]${dan}`;
}

function formatPillarLine(
  indexLabel: string,
  p: PillarInfo,
  exposures: HiddenExposure[] | undefined
): string {
  const vault = p.vaultTag ? `(${p.vaultTag})` : "";
  const warn = p.root.warnings.length ? ` ${p.root.warnings.join(" ")}` : "";
  const hour = p.hourGateLabel ? ` | ${p.hourGateLabel}` : "";
  return (
    `  • ${indexLabel}: ${canName(p.can)} ${chiName(p.chi)}` +
    ` | Can: ${canName(p.can)}=${p.canTenGod} [${p.root.label}]${warn}` +
    ` | Chi: ${chiName(p.chi)}=${p.chiTenGod}${vault}` +
    `${formatHidden(exposures, p.danThau)}` +
    ` | Nội trụ: ${p.noiTru}${hour}`
  );
}

function renderStaticAndMacro(
  chart: BaziChartV2,
  includeSysClock: boolean
): string {
  const tag = profileTag(chart);
  const gender = chart.input.gioiTinh === 1 ? "NAM" : "NỮ";
  const lines: string[] = [];
  if (includeSysClock) lines.push(sysClockLine(chart.sysClock));

  lines.push(`I. BaZi Tĩnh của [${tag}]`);
  lines.push(
    `  • Định danh & Cổng: Giới tính: ${gender} | Sinh Dương lịch: ${pad2(
      chart.solarD
    )}/${pad2(chart.solarM)}/${chart.solarY} | Tuổi tại ${
      chart.sysClock.year
    }: ${chart.ageAtSys} | Hour_Gate: ${chart.hourGate}`
  );
  lines.push(
    `  • Cốt lõi Nhật Chủ: ${canName(chart.p3.can)} (${
      CAN_ELEMENT[chart.p3.can]
    }) | Căn Nhật Chủ: ${chart.dmRoot.label} (${
      chart.dmRoot.tier
    }) | Nền tải Tài tĩnh: ${chart.nenTai} | Xét Nhật Chủ Hợp Hóa: ${
      chart.hopHoaVerdict
    }`
  );
  lines.push(
    formatPillarLine("1. Trụ Năm (P1)", chart.p1, chart.hiddenExposures.P1)
  );
  lines.push(
    formatPillarLine("2. Trụ Tháng (P2)", chart.p2, chart.hiddenExposures.P2)
  );
  lines.push(
    formatPillarLine("3. Trụ Ngày (P3)", chart.p3, chart.hiddenExposures.P3)
  );
  if (chart.p4) {
    lines.push(
      formatPillarLine("4. Trụ Giờ (P4)", chart.p4, chart.hiddenExposures.P4)
    );
  } else {
    const note = chart.boundaryNote
      ? ` [Lưu ý giao tiết: ${chart.boundaryNote}]`
      : "";
    lines.push(`  • 4. Trụ Giờ (P4): KHUYẾT GIỜ SINH${note}`);
  }

  lines.push("");
  lines.push(`II. Quan hệ tương tác phát sinh trong BaZi Tĩnh của [${tag}]`);
  lines.push(
    `  • 1. Tương tác Thiên Can: ${
      chart.staticStemInteractions.map((x) => x.text).join("; ") || "không"
    }`
  );
  lines.push(
    `  • 2. Tương tác Địa Chi: ${
      chart.staticBranchInteractions.map((x) => x.text).join("; ") || "không"
    }`
  );

  lines.push("");
  lines.push(`III. BaZi Động của [${tag}]`);
  lines.push(`  1. Đại Vận trình cuộc đời (9 Đại vận):`);
  for (const d of chart.decades) {
    const cur = d.isCurrent ? " [HIỆN TẠI]" : "";
    lines.push(
      `    • Đại vận ${d.index}${cur}: ${canName(d.can)} ${chiName(d.chi)} (${
        d.yearStart
      } - ${d.yearEnd}) | Can: ${canName(d.can)}=${tenGodOf(
        chart.p3.can,
        d.can
      )} | Chi: ${chiName(d.chi)}=${tenGodOfBranch(
        chart.p3.can,
        d.chi
      )} | Tác động gốc: ${d.interactionsSummary}`
    );
  }

  const cur = chart.currentDecade;
  lines.push(
    `  2. Đại vận hiện tại: ${
      cur
        ? `${canName(cur.can)} ${chiName(cur.chi)} (${cur.yearStart} - ${
            cur.yearEnd
          })`
        : "CHƯA_TỚI_ĐẠI_VẬN_1"
    }`
  );
  if (chart.tieuVanList.length) {
    const tv = chart.tieuVanList
      .map(
        (t) =>
          `${canName(t.can)} ${chiName(t.chi)} (${t.year}:${tenGodOf(
            chart.p3.can,
            t.can
          )}/${tenGodOfBranch(chart.p3.can, t.chi)})`
      )
      .join("; ");
    lines.push(`    • Danh sách 10 Tiểu Vận: ${tv}`);
  }

  return lines.join("\n");
}

type DynamicLevelField =
  | "daiVan"
  | "tieuVan"
  | "nguyetVan"
  | "nhatVan"
  | "thoiVan";

/** Ordered dynamic pillar levels (outermost → innermost). */
const LEVELS: ReadonlyArray<{
  code: string;
  title: string;
  scanKey: string;
  field: DynamicLevelField;
}> = [
  { code: "3.1", title: "Trụ Đại Vận", scanKey: "Đại vận", field: "daiVan" },
  { code: "3.2", title: "Trụ Tiểu Vận/Lưu Niên", scanKey: "Lưu niên", field: "tieuVan" },
  { code: "3.3", title: "Trụ Nguyệt Vận", scanKey: "Nguyệt vận", field: "nguyetVan" },
  { code: "3.4", title: "Trụ Nhật Vận", scanKey: "Nhật vận", field: "nhatVan" },
  { code: "3.5", title: "Trụ Thời Vận", scanKey: "Thời vận", field: "thoiVan" },
];

function pillarLine(
  chart: BaziChartV2,
  code: string,
  title: string,
  p: PillarInfo
): string {
  const dan = p.danThau ? " [DẫnThấu_TàngCan_Gốc]" : "";
  const tang = HIDDEN_STEMS[p.chi]
    .map(
      (h) => `${canName(h.can)}(${h.role}:${tenGodOf(chart.p3.can, h.can)})`
    )
    .join(", ");
  return (
    `    • ${code}. ${title}: ${canName(p.can)} ${chiName(p.chi)}` +
    ` | Can: ${canName(p.can)}=${p.canTenGod}${dan}` +
    ` | Chi: ${chiName(p.chi)}=${p.chiTenGod} [Tàng: ${tang}]` +
    ` | Nội trụ: ${p.noiTru}${p.hourGateLabel ? ` | ${p.hourGateLabel}` : ""}`
  );
}

/** 10-to-20-year Multi-Decade & Annual Horizon Scan rendering. */
function renderHorizonSlice(
  chart: BaziChartV2,
  slice: DynamicSliceResult,
  header: string
): string {
  const groups = slice.horizonScan ?? [];
  const totalYears = groups.reduce((n, g) => n + g.years.length, 0);
  const lines: string[] = [];
  lines.push(
    `  ${header}. Hồ sơ Động tại [${slice.label}] (Quét ${totalYears} Năm & ${groups.length} Đại Vận):`
  );
  for (const g of groups) {
    if (g.dec) {
      const d = g.dec;
      lines.push(
        `    • [Chặng Đại Vận ${d.index}: ${canName(d.can)} ${chiName(d.chi)} (${
          d.yearStart
        } - ${d.yearEnd}) — Xét ${g.subStart} - ${g.subEnd}]` +
          ` | Can: ${canName(d.can)}=${tenGodOf(chart.p3.can, d.can)}` +
          ` | Chi: ${chiName(d.chi)}=${tenGodOfBranch(chart.p3.can, d.chi)}` +
          ` | Tác động gốc: ${d.interactionsSummary}`
      );
    } else {
      lines.push(
        `    • [Chặng Trước Đại Vận 1 (trước ${chart.yearStartDecade}) — Xét ${g.subStart} - ${g.subEnd}]`
      );
    }
    for (const y of g.years) {
      const dan = y.danThau ? " [DẫnThấu_TàngCan_Gốc]" : "";
      lines.push(
        `      - Năm ${y.year} (${canName(y.can)} ${chiName(y.chi)} | Can=${
          y.canTenGod
        }${dan}, Chi=${y.chiTenGod}): ${y.hits.join("; ") || "bình hòa"}`
      );
    }
  }
  return lines.join("\n");
}

function renderDynamicSlice(
  chart: BaziChartV2,
  sliceIndex: number,
  headerPrefix?: string
): string {
  const slice = chart.dynamicSlices[sliceIndex];
  if (!slice) return "";
  const header = headerPrefix ?? "3";
  if (slice.horizonScan) return renderHorizonSlice(chart, slice, header);

  const dynCount = [
    slice.daiVan,
    slice.tieuVan,
    slice.nguyetVan,
    slice.nhatVan,
    slice.thoiVan,
  ].filter(Boolean).length;

  const lines: string[] = [];
  lines.push(
    `  ${header}. Hồ sơ Động tại [${slice.label}] (${dynCount} Trụ Động):`
  );

  for (const lv of LEVELS) {
    const p = slice[lv.field];
    if (p) lines.push(pillarLine(chart, lv.code, lv.title, p));
  }

  // Emit ALL dynamic interactions (no truncation).
  const stemTxt =
    slice.stemInteractions
      .map((x) => x.text)
      .join("; ") || "không";
  const branchTxt =
    slice.branchInteractions
      .map((x) => x.text)
      .join("; ") || "không";
  lines.push(`    + Tương tác Can động: ${stemTxt}`);
  lines.push(`    + Tương tác Chi động: ${branchTxt}`);

  return lines.join("\n");
}

/** Single-slice GET response text. */
export function formatBaziResultV2(chart: BaziChartV2): string {
  const base = renderStaticAndMacro(chart, true);
  const dyn = chart.dynamicSlices
    .map((_, i) => renderDynamicSlice(chart, i, "3"))
    .join("\n");
  return `${base}\n${dyn}`.replace(/[ \t]+$/gm, "");
}

/** Multi-profile batch with static/macro dedupe per profile. */
export function formatBaziBatchV2(body: BatchBaziRequestBody): string {
  if (!body?.profiles?.length) {
    throw new Error("profiles array is required");
  }

  const blocks: string[] = [];
  let sysPrinted = false;

  for (const profile of body.profiles) {
    validateProfile(profile);
    const slices: DynamicSliceInput[] =
      profile.slices && profile.slices.length
        ? profile.slices
        : [{}];

    const input = queryInputFromProfile(profile, slices[0]);
    const chart = computeChartV2(input, slices);

    if (!sysPrinted) {
      blocks.push(sysClockLine(chart.sysClock));
      sysPrinted = true;
    }

    blocks.push(renderStaticAndMacro(chart, false));
    blocks.push(...renderBatchDynamics(chart));
  }

  return blocks.join("\n").replace(/[ \t]+$/gm, "");
}

/**
 * Number of leading dynamic levels (0..4) shared by ALL slices with identical
 * (can, chi). Always leaves >= 1 varying pillar per slice. Stops automatically
 * at any Solar-Term / Lập Xuân / Decade boundary because those change can/chi.
 */
export function computeSharedDepth(slices: DynamicSliceResult[]): number {
  if (slices.length < 2 || slices.some((s) => s.horizonScan)) return 0;
  const activePerSlice = slices.map((s) =>
    LEVELS.filter((lv) => Boolean(s[lv.field]))
  );
  const minActive = Math.min(...activePerSlice.map((a) => a.length));
  if (minActive <= 1) return 0;

  let sharedDepth = 0;
  for (let d = 0; d <= minActive - 2; d++) {
    const ref = slices[0][LEVELS[d].field];
    const same = slices.every((s, i) => {
      const p = s[LEVELS[d].field];
      return (
        activePerSlice[i][d] === LEVELS[d] &&
        !!p &&
        !!ref &&
        p.can === ref.can &&
        p.chi === ref.chi
      );
    });
    if (!same) break;
    sharedDepth++;
  }
  return sharedDepth;
}

/** Hierarchical prefix deduplication of dynamic slices for one profile. */
function renderBatchDynamics(chart: BaziChartV2): string[] {
  const slices = chart.dynamicSlices;
  const K = slices.length;
  const sharedDepth = computeSharedDepth(slices);

  if (K === 1 || sharedDepth === 0) {
    return slices.map((_, i) =>
      renderDynamicSlice(chart, i, K === 1 ? "3" : `3.${i + 1}`)
    );
  }

  const natalScan = [chart.p1, chart.p2, chart.p3, ...(chart.p4 ? [chart.p4] : [])].map(
    (p) => ({ key: p.key, can: p.can, chi: p.chi })
  );
  const scanOpts = {
    dynamicOnly: true,
    monthChi: chart.p2.chi,
    natalStems: chart.natalStems,
  };
  const joinTxt = (hits: InteractionHit[]) =>
    hits.map((h) => h.text).join("; ") || "không";

  const out: string[] = [];

  // Shared upper base (levels 0 .. sharedDepth-1), rendered ONCE.
  const sharedLevels = LEVELS.slice(0, sharedDepth);
  const first = slices[0];
  const upper = scanInteractions(
    [
      ...natalScan,
      ...sharedLevels.map((lv) => ({
        key: lv.scanKey,
        can: first[lv.field]!.can,
        chi: first[lv.field]!.chi,
        dynamic: true,
      })),
    ],
    scanOpts
  );
  const base: string[] = [
    `  • Nền Động Chung (áp dụng chung cho ${K} mốc bên dưới):`,
  ];
  for (const lv of sharedLevels) {
    base.push(pillarLine(chart, lv.code, lv.title, first[lv.field]!));
  }
  base.push(`    + Tương tác Can nền chung: ${joinTxt(upper.stems)}`);
  base.push(`    + Tương tác Chi nền chung: ${joinTxt(upper.branches)}`);
  out.push(base.join("\n"));

  // Varying part of each slice.
  slices.forEach((slice, idx) => {
    const varyingLevels = LEVELS.slice(sharedDepth).filter((lv) =>
      Boolean(slice[lv.field])
    );
    const varyingKeys = new Set(varyingLevels.map((lv) => lv.scanKey));
    const touchesVarying = (h: InteractionHit) =>
      h.pillars.some((k) => varyingKeys.has(k));

    const lines: string[] = [
      `  3.${idx + 1}. Hồ sơ Động tại [${slice.label}] (${varyingLevels.length} Trụ Biến Thiên):`,
    ];
    for (const lv of varyingLevels) {
      lines.push(pillarLine(chart, lv.code, lv.title, slice[lv.field]!));
    }
    lines.push(
      `    + Tương tác Can riêng: ${joinTxt(slice.stemInteractions.filter(touchesVarying))}`
    );
    lines.push(
      `    + Tương tác Chi riêng: ${joinTxt(slice.branchInteractions.filter(touchesVarying))}`
    );
    out.push(lines.join("\n"));
  });

  return out;
}

function validateProfile(profile: BatchProfileInput): void {
  // Empty hoTen is allowed; do not invent a personal fallback name.
  if (profile.hoTen != null && typeof profile.hoTen !== "string") {
    throw new Error("hoTen must be a string when provided");
  }
  if (
    profile.ngaySinh == null ||
    profile.thangSinh == null ||
    profile.namSinh == null
  ) {
    throw new Error("ngaySinh, thangSinh, namSinh are required");
  }
  if (profile.gioiTinh === undefined || profile.gioiTinh === null) {
    throw new Error("gioiTinh is required");
  }
}

export function renderFromQuery(input: BaziV2QueryInput): string {
  const chart = computeChartV2(input);
  return formatBaziResultV2(chart);
}
