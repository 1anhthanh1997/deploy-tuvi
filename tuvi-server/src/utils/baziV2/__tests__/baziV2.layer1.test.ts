/**
 * Layer 1 V5.0 batch upgrade — purely parametric structural tests.
 * No personal names / real birthdates: all inputs are generic.
 */
import {
  computeChartV2,
  formatDynamicHourRange,
  normalizeDynamicSlice,
  normalizeGioiTinh,
  queryInputFromProfile,
  BatchProfileInput,
  DynamicSliceInput,
} from "../baziEngineV2";
import { computeSharedDepth, formatBaziBatchV2 } from "../baziFormatterV2";

const GENERIC_PROFILE: BatchProfileInput = {
  hoTen: "Test_Profile",
  ngaySinh: 15,
  thangSinh: 6,
  namSinh: 1990,
  gioSinh: 10,
  gioiTinh: 1,
  duongLich: true,
};

function chartWithSlices(
  slices: DynamicSliceInput[],
  profile: BatchProfileInput = GENERIC_PROFILE
) {
  return computeChartV2(queryInputFromProfile(profile, slices[0]), slices);
}

function batch(
  slices: DynamicSliceInput[],
  profile: BatchProfileInput = GENERIC_PROFILE
): string {
  return formatBaziBatchV2({ profiles: [{ ...profile, slices }] });
}

function countOf(text: string, re: RegExp): number {
  return (text.match(re) || []).length;
}

describe("Layer 1 V5.0 — native timeline normalization", () => {
  test("all 5 native timeline shapes normalize (hours 0 / 23 preserved)", () => {
    expect(
      normalizeDynamicSlice({ type: "decade", startYear: 2030, endYear: 2045 })
    ).toEqual({
      onlyDecade: true,
      namXemDaiVan: 2030,
      horizonEndYear: 2045,
      solarCalendar: true,
    });

    expect(normalizeDynamicSlice({ type: "year", year: 2031 })).toMatchObject({
      onlyDecade: false,
      namXemDaiVan: 2031,
      namXemTieuVan: 2031,
    });

    const month = normalizeDynamicSlice({ type: "month", year: 2031, month: 7 });
    expect(month).toMatchObject({ namXemTieuVan: 2031, thangLuuNguyet: 7 });
    expect(month.ngayLuuNhat).toBeUndefined();
    expect(month.gioThoiVan).toBeUndefined();

    const day = normalizeDynamicSlice({ type: "day", year: 2031, month: 7, day: 9 });
    expect(day).toMatchObject({ thangLuuNguyet: 7, ngayLuuNhat: 9 });
    expect(day.gioThoiVan).toBeUndefined();

    for (const hour of [0, 1, 22, 23]) {
      const h = normalizeDynamicSlice({
        type: "hour",
        year: 2031,
        month: 7,
        day: 9,
        hour,
      });
      expect(h.gioThoiVan).toBe(hour);
    }
    expect(
      normalizeDynamicSlice({
        type: "hour",
        year: "2031",
        month: "7",
        day: "9",
        hour: "0",
      }).gioThoiVan
    ).toBe(0);
    expect(
      normalizeDynamicSlice({
        type: "hour",
        year: 2031,
        month: 7,
        day: 9,
        hour: null,
      }).gioThoiVan
    ).toBeUndefined();
  });

  test("legacy keys still normalize; decade horizon is clamped to 25 years", () => {
    expect(
      normalizeDynamicSlice({
        namXemDaiVan: 2024,
        namXemTieuVan: 2024,
        thangLuuNguyet: 5,
        ngayLuuNhat: 10,
        gioThoiVan: 0,
      })
    ).toEqual({
      onlyDecade: false,
      namXemDaiVan: 2024,
      namXemTieuVan: 2024,
      thangLuuNguyet: 5,
      ngayLuuNhat: 10,
      gioThoiVan: 0,
    });
    expect(normalizeDynamicSlice({ namXemDaiVan: 2024 }).onlyDecade).toBe(true);
    expect(
      normalizeDynamicSlice({ onlyDecade: true, namXemDaiVan: 2024 })
    ).toMatchObject({ onlyDecade: true, namXemDaiVan: 2024 });
    expect(
      normalizeDynamicSlice({ type: "decade", startYear: 2020, endYear: 2100 })
        .horizonEndYear
    ).toBe(2044);
    expect(
      normalizeDynamicSlice({ type: "decade", startYear: 2020, endYear: 2010 })
        .horizonEndYear
    ).toBeUndefined();
  });

  test("formatDynamicHourRange: 2-hour shichen ranges, 0 = Tảo Tý, 23 = Dạ Tý", () => {
    expect(formatDynamicHourRange(0)).toBe("00:00-00:59 (Tảo Tý)");
    expect(formatDynamicHourRange(23)).toContain("23:00-23:59 (Dạ Tý");
    expect(formatDynamicHourRange(1)).toBe("01:00-02:59");
    expect(formatDynamicHourRange(2)).toBe("01:00-02:59");
    expect(formatDynamicHourRange(13)).toBe("13:00-14:59");
    expect(formatDynamicHourRange(14)).toBe("13:00-14:59");
    expect(formatDynamicHourRange(21)).toBe("21:00-22:59");
    expect(formatDynamicHourRange(22)).toBe("21:00-22:59");
  });

  test("normalizeGioiTinh variants", () => {
    for (const v of [1, "1", "nam", "male", "m", " Male ", "NAM"]) {
      expect(normalizeGioiTinh(v)).toBe(1);
    }
    for (const v of [-1, "-1", 0, "0", "nu", "nữ", "female", "f", "Female"]) {
      expect(normalizeGioiTinh(v)).toBe(-1);
    }
    expect(() => normalizeGioiTinh(undefined)).toThrow();
    expect(() => normalizeGioiTinh(null)).toThrow();
  });
});

describe("Layer 1 V5.0 — null-safe profile parsing", () => {
  test("gioSinh null → missing hour; gioSinh 0 → full 8 chars", () => {
    const missing = queryInputFromProfile({ ...GENERIC_PROFILE, gioSinh: null });
    expect(missing.gioSinh).toBeUndefined();
    expect(missing.boTruGio).toBe(true);

    const zero = queryInputFromProfile({ ...GENERIC_PROFILE, gioSinh: 0 });
    expect(zero.gioSinh).toBe(0);
    expect(zero.boTruGio).toBe(false);

    const explicit = queryInputFromProfile({
      ...GENERIC_PROFILE,
      gioSinh: 5,
      boTruGio: true,
    });
    expect(explicit.boTruGio).toBe(true);
  });

  test("lunar flags and gender variants", () => {
    const duong = (p: Partial<BatchProfileInput>) =>
      queryInputFromProfile({ ...GENERIC_PROFILE, ...p }).duongLich;
    expect(duong({ amLich: true })).toBe(false);
    expect(duong({ amLich: "on" })).toBe(false);
    expect(duong({ amLich: "TRUE" })).toBe(false);
    expect(duong({ amLich: "1" })).toBe(false);
    expect(duong({ amLich: false })).toBe(true);
    expect(duong({ amLich: null })).toBe(true);
    expect(duong({ duongLich: false })).toBe(false);
    expect(duong({})).toBe(true);

    const gt = (g: BatchProfileInput["gioiTinh"]) =>
      queryInputFromProfile({ ...GENERIC_PROFILE, gioiTinh: g }).gioiTinh;
    expect(gt("male")).toBe(1);
    expect(gt("female")).toBe(-1);
    expect(gt("nam")).toBe(1);
    expect(gt("nu")).toBe(-1);

    expect(() =>
      queryInputFromProfile({
        ...GENERIC_PROFILE,
        ngaySinh: null as unknown as number,
      })
    ).toThrow(/required/);
  });

  test("batch output: Hour_Gate and gender labels", () => {
    const missing = batch([{ type: "year", year: 2030 }], {
      ...GENERIC_PROFILE,
      gioSinh: null,
      gioiTinh: "female",
    });
    expect(missing).toContain("Hour_Gate: MISSING_6_CHARS");
    expect(missing).toContain("Giới tính: NỮ");

    const zero = batch([{ type: "year", year: 2030 }], {
      ...GENERIC_PROFILE,
      gioSinh: 0,
      gioiTinh: "male",
    });
    expect(zero).toContain("Hour_Gate: FULL_8_CHARS");
    expect(zero).toContain("Giới tính: NAM");
  });

  test("native single slices build the right pillars (year/month/day/hour 0 & 23)", () => {
    const year = chartWithSlices([{ type: "year", year: 2030 }]).dynamicSlices[0];
    expect(year.tieuVan).toBeDefined();
    expect(year.nguyetVan).toBeUndefined();

    const month = chartWithSlices([{ type: "month", year: 2030, month: 7 }])
      .dynamicSlices[0];
    expect(month.nguyetVan).toBeDefined();
    expect(month.nhatVan).toBeUndefined();

    const day = chartWithSlices([{ type: "day", year: 2030, month: 7, day: 9 }])
      .dynamicSlices[0];
    expect(day.nhatVan).toBeDefined();
    expect(day.thoiVan).toBeUndefined();

    const tao = chartWithSlices([
      { type: "hour", year: 2030, month: 7, day: 9, hour: 0 },
    ]).dynamicSlices[0];
    expect(tao.thoiVan).toBeDefined();
    expect(tao.label).toContain("Khung 00:00-00:59 (Tảo Tý)");
    expect(tao.thoiVan!.hourGateLabel).toBe("00:00-00:59 (Tảo Tý)");

    const da = chartWithSlices([
      { type: "hour", year: 2030, month: 7, day: 9, hour: 23 },
    ]).dynamicSlices[0];
    expect(da.thoiVan).toBeDefined();
    expect(da.label).toContain("Khung 23:00-23:59 (Dạ Tý");
    // Dạ Tý keeps the Day pillar but changes the hour stem vs Tảo Tý.
    expect(da.nhatVan!.can).toBe(tao.nhatVan!.can);
    expect(da.thoiVan!.can).not.toBe(tao.thoiVan!.can);
  });

  test("lunar-born profile: native (Gregorian) slice dates are not reinterpreted as lunar", () => {
    const slice: DynamicSliceInput = { type: "day", year: 2030, month: 7, day: 31 };
    const a = chartWithSlices([slice], { ...GENERIC_PROFILE, amLich: true })
      .dynamicSlices[0];
    const b = chartWithSlices([slice], { ...GENERIC_PROFILE, amLich: false })
      .dynamicSlices[0];
    expect(a.nhatVan!.can).toBe(b.nhatVan!.can);
    expect(a.nhatVan!.chi).toBe(b.nhatVan!.chi);
  });
});

describe("Layer 1 V5.0 — hierarchical prefix deduplication", () => {
  const base = chartWithSlices([{ type: "year", year: 2030 }]);
  // A year safely inside Đại Vận 1 (and with room for +2 inside the same decade).
  const Y = base.yearStartDecade + 2;

  test("sharedDepth === 1: multi-year in the same Decade", () => {
    const slices: DynamicSliceInput[] = [Y, Y + 1, Y + 2].map((y) => ({
      type: "year",
      year: y,
    }));
    const chart = chartWithSlices(slices);
    expect(computeSharedDepth(chart.dynamicSlices)).toBe(1);

    const text = batch(slices);
    expect(countOf(text, /Nền Động Chung/g)).toBe(1);
    expect(countOf(text, /Hồ sơ Động tại \[/g)).toBe(3);
    expect(countOf(text, /3\.1\. Trụ Đại Vận/g)).toBe(1);
    expect(countOf(text, /3\.2\. Trụ Tiểu Vận\/Lưu Niên/g)).toBe(3);
    expect(countOf(text, /\(1 Trụ Biến Thiên\)/g)).toBe(3);
    expect(countOf(text, /I\. BaZi Tĩnh/g)).toBe(1);
  });

  test("sharedDepth === 2: multi-month in the same Solar BaZi year", () => {
    const slices: DynamicSliceInput[] = [3, 4, 5].map((m) => ({
      type: "month",
      year: Y,
      month: m,
    }));
    expect(computeSharedDepth(chartWithSlices(slices).dynamicSlices)).toBe(2);

    const text = batch(slices);
    expect(countOf(text, /3\.1\. Trụ Đại Vận/g)).toBe(1);
    expect(countOf(text, /3\.2\. Trụ Tiểu Vận\/Lưu Niên/g)).toBe(1);
    expect(countOf(text, /3\.3\. Trụ Nguyệt Vận/g)).toBe(3);
    expect(countOf(text, /Hồ sơ Động tại \[/g)).toBe(3);
    expect(text).toContain("Tương tác Can nền chung:");
    expect(text).toContain("Tương tác Chi riêng:");
  });

  test("sharedDepth === 3: full 7-day Mon..Sun week inside one month", () => {
    const slices: DynamicSliceInput[] = [10, 11, 12, 13, 14, 15, 16].map(
      (d) => ({ type: "day", year: Y, month: 3, day: d })
    );
    const chart = chartWithSlices(slices);
    expect(chart.dynamicSlices).toHaveLength(7);
    expect(computeSharedDepth(chart.dynamicSlices)).toBe(3);

    const text = batch(slices);
    expect(countOf(text, /Hồ sơ Động tại \[/g)).toBe(7);
    expect(countOf(text, /3\.3\. Trụ Nguyệt Vận/g)).toBe(1);
    expect(countOf(text, /3\.4\. Trụ Nhật Vận/g)).toBe(7);
  });

  test("sharedDepth === 4: multi-hour on the same day (incl. Tảo Tý + Dạ Tý)", () => {
    const slices: DynamicSliceInput[] = [0, 1, 13, 23].map((h) => ({
      type: "hour",
      year: Y,
      month: 3,
      day: 12,
      hour: h,
    }));
    expect(computeSharedDepth(chartWithSlices(slices).dynamicSlices)).toBe(4);

    const text = batch(slices);
    expect(countOf(text, /Hồ sơ Động tại \[/g)).toBe(4);
    expect(countOf(text, /3\.4\. Trụ Nhật Vận/g)).toBe(1);
    expect(countOf(text, /3\.5\. Trụ Thời Vận/g)).toBe(4);
    expect(text).toContain("Khung 00:00-00:59 (Tảo Tý)");
    expect(text).toContain("Khung 23:00-23:59 (Dạ Tý");
  });

  test("Solar-Term / Decade boundaries step sharedDepth back", () => {
    // Jan 15 is still the previous Solar BaZi year; Feb 15 is the new one.
    const months: DynamicSliceInput[] = [1, 2].map((m) => ({
      type: "month",
      year: Y,
      month: m,
    }));
    expect(computeSharedDepth(chartWithSlices(months).dynamicSlices)).toBe(1);

    // Days straddling Lập Xuân (~Feb 4): Lưu Niên and Nguyệt Vận both change.
    const days: DynamicSliceInput[] = [3, 5].map((d) => ({
      type: "day",
      year: Y,
      month: 2,
      day: d,
    }));
    expect(computeSharedDepth(chartWithSlices(days).dynamicSlices)).toBe(1);

    // Different Decades → no shared prefix at all.
    const cross: DynamicSliceInput[] = [Y, Y + 10].map((y) => ({
      type: "year",
      year: y,
    }));
    expect(computeSharedDepth(chartWithSlices(cross).dynamicSlices)).toBe(0);
    const crossText = batch(cross);
    expect(crossText).not.toContain("Nền Động Chung");
    expect(countOf(crossText, /3\.1\. Trụ Đại Vận/g)).toBe(2);
  });

  test("K === 1 renders the full slice with header '3' (no shared base)", () => {
    const text = batch([{ type: "year", year: Y }]);
    expect(text).not.toContain("Nền Động Chung");
    expect(text).toContain("  3. Hồ sơ Động tại [");
    expect(text).toContain("(2 Trụ Động)");
  });

  test("varying interactions only contain hits touching varying pillars", () => {
    const text = batch(
      [3, 4].map((m) => ({ type: "month", year: Y, month: m }) as DynamicSliceInput)
    );
    const lines = text
      .split("\n")
      .filter(
        (l) =>
          l.includes("Tương tác Can riêng:") ||
          l.includes("Tương tác Chi riêng:")
      );
    expect(lines).toHaveLength(4);
    for (const line of lines) {
      for (const hit of line.replace(/^.*?riêng: /, "").split("; ")) {
        if (hit === "không") continue;
        expect(hit).toContain("Nguyệt vận");
      }
    }
  });
});

describe("Layer 1 V5.0 — 10-to-20-year horizon scan", () => {
  const base = chartWithSlices([{ type: "year", year: 2030 }]);
  const d1 = base.decades[0];
  const d2 = base.decades[1];

  test("10 years inside 1 Decade → 1 group, 10 yearly lines", () => {
    const slice: DynamicSliceInput = {
      type: "decade",
      startYear: d1.yearStart,
      endYear: d1.yearStart + 9,
    };
    const s = chartWithSlices([slice]).dynamicSlices[0];
    expect(s.label).toBe(`Quét Vận Trình ${d1.yearStart} - ${d1.yearStart + 9}`);
    expect(s.horizonScan).toHaveLength(1);
    expect(s.horizonScan![0].dec!.index).toBe(1);
    expect(s.horizonScan![0].years).toHaveLength(10);

    const text = batch([slice]);
    expect(text).toContain(
      `Hồ sơ Động tại [Quét Vận Trình ${d1.yearStart} - ${d1.yearStart + 9}]`
    );
    expect(text).toContain("(Quét 10 Năm & 1 Đại Vận)");
    expect(text).toContain("[Chặng Đại Vận 1:");
    expect(countOf(text, /^ {6}- Năm \d{4} \(/gm)).toBe(10);
    expect(text).toContain("  3. Hồ sơ Động tại [Quét Vận Trình");
  });

  test("20 years across 2-3 Decades split correctly", () => {
    const start = d1.yearStart + 5;
    const groups = chartWithSlices([
      { type: "decade", startYear: start, endYear: start + 19 },
    ]).dynamicSlices[0].horizonScan!;
    expect(groups.map((g) => g.dec!.index)).toEqual([1, 2, 3]);
    expect(groups[0]).toMatchObject({ subStart: start, subEnd: d1.yearEnd });
    expect(groups[1]).toMatchObject({
      subStart: d2.yearStart,
      subEnd: d2.yearEnd,
    });
    expect(groups.reduce((n, g) => n + g.years.length, 0)).toBe(20);

    const aligned = chartWithSlices([
      { type: "decade", startYear: d1.yearStart, endYear: d2.yearEnd },
    ]).dynamicSlices[0].horizonScan!;
    expect(aligned).toHaveLength(2);
    expect(aligned[0].years).toHaveLength(10);
    expect(aligned[1].years).toHaveLength(10);
  });

  test("years before Đại Vận 1 are grouped without a decade; hits only reference LN", () => {
    const start = base.yearStartDecade - 3;
    const slice: DynamicSliceInput = {
      type: "decade",
      startYear: start,
      endYear: start + 5,
    };
    const groups = chartWithSlices([slice]).dynamicSlices[0].horizonScan!;
    expect(groups[0].dec).toBeUndefined();
    expect(groups[0].years).toHaveLength(3);
    expect(groups[1].dec!.index).toBe(1);
    expect(batch([slice])).toContain("Trước Đại Vận 1");
    for (const g of groups) {
      for (const y of g.years) {
        for (const h of y.hits) expect(h).toContain("LN");
      }
    }
  });

  test("horizon is clamped to 25 years; no endYear keeps legacy single Trụ Đại Vận", () => {
    const clamped = chartWithSlices([
      { type: "decade", startYear: d1.yearStart, endYear: d1.yearStart + 60 },
    ]).dynamicSlices[0].horizonScan!;
    expect(clamped.reduce((n, g) => n + g.years.length, 0)).toBe(25);

    const legacy = batch([{ type: "decade", startYear: d1.yearStart }]);
    expect(legacy).toContain("(1 Trụ Động)");
    expect(legacy).not.toContain("Quét Vận Trình");
  });

  test("multi-profile batch: static once per profile, SYS_CLOCK once", () => {
    const text = formatBaziBatchV2({
      profiles: [
        {
          ...GENERIC_PROFILE,
          slices: [
            {
              type: "decade",
              startYear: d1.yearStart,
              endYear: d1.yearStart + 9,
            },
          ],
        },
        {
          ...GENERIC_PROFILE,
          namSinh: 1985,
          gioiTinh: "female",
          gioSinh: null,
          slices: [
            { type: "year", year: 2030 },
            { type: "year", year: 2031 },
          ],
        },
      ],
    });
    expect(countOf(text, /I\. BaZi Tĩnh/g)).toBe(2);
    expect(countOf(text, /\[SYS_CLOCK:/g)).toBe(1);
    expect(countOf(text, /Quét Vận Trình/g)).toBe(1);
    expect(countOf(text, /Nền Động Chung/g)).toBeLessThanOrEqual(1);
  });
});
