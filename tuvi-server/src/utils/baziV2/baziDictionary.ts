/**
 * Classical Tử Bình lookup tables.
 * ZERO Tử Vi / Thần Sát / 12 Trường Sinh / Nạp Âm Ten Gods.
 */

export type Element = "Mộc" | "Hỏa" | "Thổ" | "Kim" | "Thủy";
export type HiddenRole = "Bản" | "Trung" | "Dư";
export type TenGod =
  | "Nhật Chủ"
  | "Tỷ Kiên"
  | "Kiếp Tài"
  | "Thực Thần"
  | "Thương Quan"
  | "Chính Tài"
  | "Thiên Tài"
  | "Chính Quan"
  | "Thất Sát"
  | "Chính Ấn"
  | "Kiêu Thần";

export const CAN_NAMES = [
  "",
  "Giáp",
  "Ất",
  "Bính",
  "Đinh",
  "Mậu",
  "Kỷ",
  "Canh",
  "Tân",
  "Nhâm",
  "Quý",
] as const;

/** Always spell branch 6 as "Tỵ" — never "Tị". */
export const CHI_NAMES = [
  "",
  "Tý",
  "Sửu",
  "Dần",
  "Mão",
  "Thìn",
  "Tỵ",
  "Ngọ",
  "Mùi",
  "Thân",
  "Dậu",
  "Tuất",
  "Hợi",
] as const;

export const CAN_ELEMENT: Record<number, Element> = {
  1: "Mộc",
  2: "Mộc",
  3: "Hỏa",
  4: "Hỏa",
  5: "Thổ",
  6: "Thổ",
  7: "Kim",
  8: "Kim",
  9: "Thủy",
  10: "Thủy",
};

export const CHI_ELEMENT: Record<number, Element> = {
  1: "Thủy",
  2: "Thổ",
  3: "Mộc",
  4: "Mộc",
  5: "Thổ",
  6: "Hỏa",
  7: "Hỏa",
  8: "Thổ",
  9: "Kim",
  10: "Kim",
  11: "Thổ",
  12: "Thủy",
};

export interface HiddenStem {
  can: number;
  role: HiddenRole;
}

export const HIDDEN_STEMS: Record<number, HiddenStem[]> = {
  1: [{ can: 10, role: "Bản" }],
  2: [
    { can: 6, role: "Bản" },
    { can: 10, role: "Trung" },
    { can: 8, role: "Dư" },
  ],
  3: [
    { can: 1, role: "Bản" },
    { can: 3, role: "Trung" },
    { can: 5, role: "Dư" },
  ],
  4: [{ can: 2, role: "Bản" }],
  5: [
    { can: 5, role: "Bản" },
    { can: 2, role: "Trung" },
    { can: 10, role: "Dư" },
  ],
  6: [
    { can: 3, role: "Bản" },
    { can: 7, role: "Trung" },
    { can: 5, role: "Dư" },
  ],
  7: [
    { can: 4, role: "Bản" },
    { can: 6, role: "Trung" },
  ],
  8: [
    { can: 6, role: "Bản" },
    { can: 4, role: "Trung" },
    { can: 2, role: "Dư" },
  ],
  9: [
    { can: 7, role: "Bản" },
    { can: 9, role: "Trung" },
    { can: 5, role: "Dư" },
  ],
  10: [{ can: 8, role: "Bản" }],
  11: [
    { can: 5, role: "Bản" },
    { can: 8, role: "Trung" },
    { can: 4, role: "Dư" },
  ],
  12: [
    { can: 9, role: "Bản" },
    { can: 1, role: "Trung" },
  ],
};

export const VAULT_TAG: Partial<Record<number, string>> = {
  2: "ThấpThổ-KimKhố",
  5: "ThấpThổ-ThủyKhố",
  8: "TáoThổ-MộcKhố",
  11: "TáoThổ-HỏaThổKhố",
};

const ELEMENT_ORDER: Element[] = ["Mộc", "Hỏa", "Thổ", "Kim", "Thủy"];

export function births(a: Element, b: Element): boolean {
  return ELEMENT_ORDER[(ELEMENT_ORDER.indexOf(a) + 1) % 5] === b;
}

export function controls(a: Element, b: Element): boolean {
  return ELEMENT_ORDER[(ELEMENT_ORDER.indexOf(a) + 2) % 5] === b;
}

/** Ten God of `targetCan` relative to Day Master `dmCan`. */
export function tenGodOf(dmCan: number, targetCan: number): TenGod {
  const dmEl = CAN_ELEMENT[dmCan];
  const tgEl = CAN_ELEMENT[targetCan];
  const samePolarity = dmCan % 2 === targetCan % 2;

  if (tgEl === dmEl) return samePolarity ? "Tỷ Kiên" : "Kiếp Tài";
  if (births(dmEl, tgEl)) return samePolarity ? "Thực Thần" : "Thương Quan";
  if (controls(dmEl, tgEl)) return samePolarity ? "Thiên Tài" : "Chính Tài";
  if (controls(tgEl, dmEl)) return samePolarity ? "Thất Sát" : "Chính Quan";
  // tg births dm
  return samePolarity ? "Kiêu Thần" : "Chính Ấn";
}

export function tenGodOfBranch(dmCan: number, chi: number): TenGod {
  const ban = HIDDEN_STEMS[chi][0].can;
  return tenGodOf(dmCan, ban);
}

export type NoiTruLabel =
  | "ĐồngKhí"
  | "TươngSinh"
  | "CáiĐầu(Can khắc Chi)"
  | "TiệtCước(Chi khắc Can)";

export function noiTruRelation(can: number, chi: number): NoiTruLabel {
  const canEl = CAN_ELEMENT[can];
  const chiEl = CHI_ELEMENT[chi];
  if (canEl === chiEl) return "ĐồngKhí";
  if (births(canEl, chiEl) || births(chiEl, canEl)) return "TươngSinh";
  if (controls(canEl, chiEl)) return "CáiĐầu(Can khắc Chi)";
  return "TiệtCước(Chi khắc Can)";
}

/** Ngũ Hợp pairs: [canA, canB, transformed element] */
export const NGU_HOP: Array<[number, number, Element]> = [
  [1, 6, "Thổ"],
  [2, 7, "Kim"],
  [3, 8, "Thủy"],
  [4, 9, "Mộc"],
  [5, 10, "Hỏa"],
];

export const THIEN_CAN_XUNG: Array<[number, number]> = [
  [1, 7],
  [2, 8],
  [3, 9],
  [4, 10],
];

/** 6 non-clashing directional stem controls */
export const THIEN_CAN_KHAC: Array<[number, number]> = [
  [1, 5],
  [2, 6],
  [3, 7],
  [4, 8],
  [5, 9],
  [6, 10],
];

export const LUC_HOP: Array<[number, number, Element]> = [
  [1, 2, "Thổ"],
  [3, 12, "Mộc"],
  [4, 11, "Hỏa"],
  [5, 10, "Kim"],
  [6, 9, "Thủy"],
  [7, 8, "Thổ"],
];

export const AM_HOP: Array<[number, number]> = [
  [4, 9],
  [3, 2],
  [7, 12],
];

export const LUC_XUNG: Array<[number, number]> = [
  [1, 7],
  [2, 8],
  [3, 9],
  [4, 10],
  [5, 11],
  [6, 12],
];

/** Lục Hại — exact 6 pairs (Mão-Ngọ is NEVER xuyên). */
export const TUONG_XUYEN: Array<[number, number]> = [
  [1, 8], // Tý-Mùi
  [2, 7], // Sửu-Ngọ
  [3, 6], // Dần-Tỵ
  [4, 5], // Mão-Thìn
  [9, 12], // Thân-Hợi
  [10, 11], // Dậu-Tuất
];

/** Lục Phá — exact 6 pairs (Mão-Ngọ is phá only). */
export const TUONG_PHA: Array<[number, number]> = [
  [1, 10], // Tý-Dậu
  [4, 7], // Mão-Ngọ
  [5, 2], // Thìn-Sửu
  [11, 8], // Tuất-Mùi
  [3, 12], // Dần-Hợi
  [6, 9], // Tỵ-Thân
];

/** Vault branches used in Lục Hợp đóng khố labels. */
export const VAULT_CHI = new Set([2, 5, 8, 11]); // Sửu, Thìn, Mùi, Tuất

export const NHI_HINH: [number, number] = [1, 4];
export const TU_HINH = new Set([5, 7, 10, 12]);

export const TAM_HOI: Array<[number, number, number, Element]> = [
  [12, 1, 2, "Thủy"],
  [3, 4, 5, "Mộc"],
  [6, 7, 8, "Hỏa"],
  [9, 10, 11, "Kim"],
];

export const TAM_HOP: Array<[number, number, number, Element]> = [
  [3, 7, 11, "Hỏa"],
  [6, 10, 2, "Kim"],
  [9, 1, 5, "Thủy"],
  [12, 4, 8, "Mộc"],
];

export const TAM_HINH: Array<{
  branches: [number, number, number];
  label: string;
}> = [
  { branches: [3, 6, 9], label: "Tam hình vô ân" },
  { branches: [2, 8, 11], label: "Tam hình ỷ thế" },
];

export const CARDINAL_CHI = new Set([1, 4, 7, 10]); // Tý Mão Ngọ Dậu

export const KHO_LUC_HOP = new Set([
  "1-2",
  "2-1",
  "4-11",
  "11-4",
  "5-10",
  "10-5",
  "7-8",
  "8-7",
]);

export function pairKey(a: number, b: number): string {
  return `${a}-${b}`;
}

export function sortedPairKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export function canName(can: number): string {
  return CAN_NAMES[can] ?? `?${can}`;
}

export function chiName(chi: number): string {
  return CHI_NAMES[chi] ?? `?${chi}`;
}

export function yearStemBranch(baziYear: number): { can: number; chi: number } {
  return {
    can: (((baziYear - 4) % 10) + 10) % 10 + 1,
    chi: (((baziYear - 4) % 12) + 12) % 12 + 1,
  };
}

export function stepStem(can: number, delta: number): number {
  return ((((can - 1 + delta) % 10) + 10) % 10) + 1;
}

export function stepBranch(chi: number, delta: number): number {
  return ((((chi - 1 + delta) % 12) + 12) % 12) + 1;
}

export const FIRE_HOT_TOKENS = new Set([
  "can:3",
  "can:4",
  "chi:6",
  "chi:7",
  "chi:8",
  "chi:11",
  "chi:3",
]);
export const WATER_WET_TOKENS = new Set([
  "can:9",
  "can:10",
  "chi:12",
  "chi:1",
  "chi:5",
  "chi:2",
]);
