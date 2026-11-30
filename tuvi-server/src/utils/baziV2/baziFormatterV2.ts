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
  HiddenExposure,
  PillarInfo,
  queryInputFromProfile,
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

function renderDynamicSlice(
  chart: BaziChartV2,
  sliceIndex: number,
  headerPrefix?: string
): string {
  const slice = chart.dynamicSlices[sliceIndex];
  if (!slice) return "";
  const dynCount = [
    slice.daiVan,
    slice.tieuVan,
    slice.nguyetVan,
    slice.nhatVan,
    slice.thoiVan,
  ].filter(Boolean).length;

  const lines: string[] = [];
  const header = headerPrefix ?? "3";
  lines.push(
    `  ${header}. Hồ sơ Động tại [${slice.label}] (${dynCount} Trụ Động):`
  );

  const emit = (code: string, title: string, p?: PillarInfo) => {
    if (!p) return;
    const dan = p.danThau ? " [DẫnThấu_TàngCan_Gốc]" : "";
    const tang = HIDDEN_STEMS[p.chi]
      .map(
        (h) =>
          `${canName(h.can)}(${h.role}:${tenGodOf(chart.p3.can, h.can)})`
      )
      .join(", ");
    lines.push(
      `    • ${code}. ${title}: ${canName(p.can)} ${chiName(p.chi)}` +
        ` | Can: ${canName(p.can)}=${p.canTenGod}${dan}` +
        ` | Chi: ${chiName(p.chi)}=${p.chiTenGod} [Tàng: ${tang}]` +
        ` | Nội trụ: ${p.noiTru}`
    );
  };

  emit("3.1", "Trụ Đại Vận", slice.daiVan);
  emit("3.2", "Trụ Tiểu Vận/Lưu Niên", slice.tieuVan);
  emit("3.3", "Trụ Nguyệt Vận", slice.nguyetVan);
  emit("3.4", "Trụ Nhật Vận", slice.nhatVan);
  emit("3.5", "Trụ Thời Vận", slice.thoiVan);

  // Keep dynamic interaction lines compact for batch token savings; III.1 stays untruncated.
  const stemTxt =
    slice.stemInteractions
      .slice(0, 8)
      .map((x) => x.text)
      .join("; ") || "không";
  const branchTxt =
    slice.branchInteractions
      .slice(0, 8)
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
    for (let i = 0; i < chart.dynamicSlices.length; i++) {
      blocks.push(renderDynamicSlice(chart, i, `3.${i + 1}`));
    }
  }

  return blocks.join("\n").replace(/[ \t]+$/gm, "");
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
