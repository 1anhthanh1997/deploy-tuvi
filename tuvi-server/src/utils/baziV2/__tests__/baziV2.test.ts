import { canName, chiName, noiTruRelation } from "../baziDictionary";
import {
  analyzeStemRoots,
  computeChartV2,
  resolveHourPillar,
  scanInteractions,
  BaziV2QueryInput,
} from "../baziEngineV2";
import {
  formatBaziBatchV2,
  formatBaziResultV2,
  renderFromQuery,
} from "../baziFormatterV2";
import { getLapXuan, jdFromYmdHms, ymdFromJdUtc } from "../baziSolarTerms";

function baseInput(
  partial: Partial<BaziV2QueryInput> &
    Pick<BaziV2QueryInput, "ngaySinh" | "thangSinh" | "namSinh">
): BaziV2QueryInput {
  return {
    hoTen: "Test_Boundary_A",
    gioiTinh: 1,
    duongLich: true,
    boTruGio: false,
    timeZone: 7,
    gioSinh: 12,
    phutSinh: 0,
    ...partial,
  };
}

describe("BaZi V2 acceptance invariants", () => {
  test("1) Lập Xuân vs Lunar New Year boundary", () => {
    const a = computeChartV2(
      baseInput({
        ngaySinh: 6,
        thangSinh: 2,
        namSinh: 2024,
        gioSinh: 12,
        phutSinh: 0,
      })
    );
    expect(`${canName(a.p1.can)} ${chiName(a.p1.chi)}`).toBe("Giáp Thìn");
    expect(`${canName(a.p2.can)} ${chiName(a.p2.chi)}`).toBe("Bính Dần");
    expect(`${canName(a.p3.can)} ${chiName(a.p3.chi)}`).toBe("Canh Tý");

    const lap2024 = getLapXuan(2024);
    const local = ymdFromJdUtc(lap2024.jdUtc, 7);
    expect(local.day).toBe(4);
    expect(local.month).toBe(2);

    const b = computeChartV2(
      baseInput({
        ngaySinh: 30,
        thangSinh: 1,
        namSinh: 2025,
        gioSinh: 12,
        phutSinh: 0,
        hoTen: "Test_Boundary_B",
      })
    );
    expect(`${canName(b.p1.can)} ${chiName(b.p1.chi)}`).toBe("Giáp Thìn");
    expect(`${canName(b.p2.can)} ${chiName(b.p2.chi)}`).toBe("Đinh Sửu");
    expect(`${canName(b.p3.can)} ${chiName(b.p3.chi)}`).toBe("Kỷ Hợi");
  });

  test("2) Dec/Jan year-wrap major luck ageStartDecade", () => {
    const chart = computeChartV2(
      baseInput({
        ngaySinh: 20,
        thangSinh: 12,
        namSinh: 2000,
        gioSinh: 12,
        phutSinh: 30,
        gioiTinh: 1,
      })
    );
    expect(chart.ageStartDecade).toBe(5);
    expect(chart.yearStartDecade).toBe(2005);
    expect(chart.ageStartDecade).toBeLessThanOrEqual(100);
  });

  test("3) Tảo Tý vs Dạ Tý separation", () => {
    const tao = computeChartV2(
      baseInput({
        ngaySinh: 10,
        thangSinh: 5,
        namSinh: 2026,
        gioSinh: 0,
        phutSinh: 0,
      })
    );
    expect(`${canName(tao.p3.can)} ${chiName(tao.p3.chi)}`).toBe("Giáp Thân");
    expect(tao.p4).toBeDefined();
    expect(`${canName(tao.p4!.can)} ${chiName(tao.p4!.chi)}`).toBe("Giáp Tý");

    const da = computeChartV2(
      baseInput({
        ngaySinh: 10,
        thangSinh: 5,
        namSinh: 2026,
        gioSinh: 23,
        phutSinh: 0,
      })
    );
    expect(`${canName(da.p3.can)} ${chiName(da.p3.chi)}`).toBe("Giáp Thân");
    expect(`${canName(da.p4!.can)} ${chiName(da.p4!.chi)}`).toBe("Bính Tý");

    const next = computeChartV2(
      baseInput({
        ngaySinh: 11,
        thangSinh: 5,
        namSinh: 2026,
        gioSinh: 0,
        phutSinh: 0,
      })
    );
    expect(`${canName(next.p3.can)} ${chiName(next.p3.chi)}`).toBe("Ất Dậu");
    expect(`${canName(next.p4!.can)} ${chiName(next.p4!.chi)}`).toBe("Bính Tý");

    // Hour helper sanity
    const hp0 = resolveHourPillar(1, 0);
    expect(hp0.chiGio).toBe(1);
    const hp23 = resolveHourPillar(1, 23);
    expect(hp23.baseDayCan).toBe(2);
  });

  test("4) Missing birth hour + nhatVan/thoiVan + deterministic terms", () => {
    const text = renderFromQuery(
      baseInput({
        hoTen: "Test_Boundary_A",
        ngaySinh: 15,
        thangSinh: 6,
        namSinh: 1990,
        gioSinh: undefined,
        boTruGio: true,
        namXemDaiVan: 2024,
        namXemTieuVan: 2024,
        thangLuuNguyet: 5,
        ngayLuuNhat: 10,
        gioThoiVan: 14,
      })
    );

    expect(text).toContain("Hour_Gate: MISSING_6_CHARS");
    expect(text).toContain("3.4. Trụ Nhật Vận");
    expect(text).toContain("3.5. Trụ Thời Vận");
    expect(text).not.toContain("tự kiểm tra xem có hợp Hóa không");
    expect(text).not.toContain("Thiên Ấn");
    expect(text).not.toContain("Thiên Quan");
    expect(text).not.toContain("Tị");
  });

  test("5) Batch endpoint deduplication", () => {
    const slices = [2, 3, 4, 5, 6].map((m) => ({
      namXemDaiVan: 2024,
      namXemTieuVan: 2024,
      thangLuuNguyet: m,
      ngayLuuNhat: 15,
      gioThoiVan: 12,
    }));

    const profile = {
      hoTen: "Test_Boundary_A",
      ngaySinh: 15,
      thangSinh: 6,
      namSinh: 1990,
      gioSinh: 10,
      gioiTinh: 1 as const,
      duongLich: true,
      slices,
    };

    const batch = formatBaziBatchV2({ profiles: [profile] });
    const staticCount = (batch.match(/I\. BaZi Tĩnh/g) || []).length;
    expect(staticCount).toBe(1);

    // Hierarchical prefix dedupe: Đại Vận + Lưu Niên are shared (months 2..6 in one
    // Solar BaZi year), so they are rendered ONCE; Nguyệt/Nhật/Thời vary per slice.
    expect(batch).toContain("Nền Động Chung (áp dụng chung cho 5 mốc bên dưới)");
    expect((batch.match(/Hồ sơ Động tại \[/g) || []).length).toBe(5);
    expect((batch.match(/3\.1\. Trụ Đại Vận/g) || []).length).toBe(1);
    expect((batch.match(/3\.2\. Trụ Tiểu Vận\/Lưu Niên/g) || []).length).toBe(1);
    expect((batch.match(/3\.3\. Trụ Nguyệt Vận/g) || []).length).toBe(5);
    expect((batch.match(/3\.4\. Trụ Nhật Vận/g) || []).length).toBe(5);
    expect((batch.match(/3\.5\. Trụ Thời Vận/g) || []).length).toBe(5);

    const singles = slices.map((s) =>
      formatBaziResultV2(
        computeChartV2({
          hoTen: profile.hoTen,
          ngaySinh: profile.ngaySinh,
          thangSinh: profile.thangSinh,
          namSinh: profile.namSinh,
          gioSinh: profile.gioSinh,
          gioiTinh: 1,
          duongLich: true,
          boTruGio: false,
          timeZone: 7,
          ...s,
        })
      )
    );
    const concatLen = singles.join("\n").length;
    const reduction = 1 - batch.length / concatLen;
    // Un-truncated dynamic interactions + hour-gate labels lower the ratio vs the original >0.6 target;
    // structural dedupe (static once / 5 dynamic blocks) remains the hard invariant.
    expect(reduction).toBeGreaterThan(0.5);
  });

  test("V2.1) Mão-Ngọ is phá only, never hại", () => {
    const { branches } = scanInteractions(
      [
        { key: "P1", can: 1, chi: 4 }, // Mão
        { key: "P2", can: 3, chi: 7 }, // Ngọ
      ],
      {}
    );
    const texts = branches.map((b) => b.text).join(" | ");
    expect(texts).toMatch(/phá/);
    expect(texts).not.toMatch(/hại/);
    expect(branches.some((b) => b.kind === "Tương Phá")).toBe(true);
    expect(branches.some((b) => b.kind === "Tương Hại")).toBe(false);
  });

  test("V2.1) P3 Can labeled Nhật Chủ, not Tỷ Kiên", () => {
    const text = formatBaziResultV2(
      computeChartV2(
        baseInput({
          ngaySinh: 10,
          thangSinh: 5,
          namSinh: 2026,
          gioSinh: 12,
        })
      )
    );
    const p3 = text
      .split("\n")
      .find((l) => l.includes("3. Trụ Ngày (P3):"));
    expect(p3).toBeDefined();
    expect(p3!).toContain("=Nhật Chủ");
    expect(p3!).not.toContain("=Tỷ Kiên");
  });

  test("V2.1) III.1 decade lines keep Branch xung/Tam Hợp alongside Stem hits", () => {
    // Natal with Thìn + Dần; force decade Tuất (xung Thìn) and Ngọ (Tam Hợp Dần-Ngọ-Tuất potential via ĐV)
    const natal = [
      { key: "P1", can: 5, chi: 5 }, // Mậu Thìn
      { key: "P2", can: 1, chi: 3 }, // Giáp Dần
      { key: "P3", can: 3, chi: 4 }, // Bính Mão
      { key: "P4", can: 7, chi: 1 }, // Canh Tý
    ];
    const decade = { key: "ĐV", can: 8, chi: 11, dynamic: true as const }; // Tân Tuất
    const { stems, branches } = scanInteractions([...natal, decade], {
      dynamicOnly: true,
    });
    const summary = [...stems, ...branches].map((x) => x.text).join("; ");
    expect(summary.length).toBeGreaterThan(0);
    // Must retain branch xung even if stem interactions also exist
    expect(summary).toMatch(/xung/);
    // Full list (no truncation to 2): stem+branch both present when both match
    if (stems.length >= 1 && branches.length >= 1) {
      expect(summary).toContain(stems[0].text);
      expect(summary).toContain(branches[0].text);
      if (branches.length >= 2) {
        expect(summary).toContain(branches[1].text);
      }
    }

    const chart = computeChartV2(
      baseInput({
        ngaySinh: 20,
        thangSinh: 12,
        namSinh: 2000,
        gioSinh: 12,
        phutSinh: 30,
        gioiTinh: 1,
      })
    );
    const text = formatBaziResultV2(chart);
    const decadeLines = text
      .split("\n")
      .filter((l) => l.includes("• Đại vận "));
    expect(decadeLines.length).toBe(9);
    // At least one decade line should expose a branch clash/frame token when present in summary
    const joined = decadeLines.join("\n");
    expect(joined.includes("Tác động gốc:")).toBe(true);
  });

});

// ---------------------------------------------------------------------------
// Part III — algorithmic unit tests (abstract pillars only, no personal data)
// ---------------------------------------------------------------------------
type SP = { key: string; can: number; chi: number; dynamic?: boolean };

/** Build natal pillars P1..Pn from branch list (cans are arbitrary non-interacting filler). */
function natalFromChis(chis: number[], cans?: number[]): SP[] {
  return chis.map((chi, i) => ({
    key: `P${i + 1}`,
    can: cans ? cans[i] : 1,
    chi,
  }));
}

const FORBIDDEN_VOCAB = /xuyên|Ám Hợp|Bán Tam Hình|HỢP_ĐÓNG_KHỐ|HỢP_TRÓI/;

describe("BaZi V2 Part III — orthodox algorithms", () => {
  test("orthodox vocabulary: no legacy/non-classical terms anywhere", () => {
    const texts: string[] = [];
    // Exhaustive 2-pillar branch scan (+ stems) over every chi/can pairing.
    for (let a = 1; a <= 12; a++) {
      for (let b = 1; b <= 12; b++) {
        const r = scanInteractions(
          [
            { key: "P1", can: ((a - 1) % 10) + 1, chi: a },
            { key: "P2", can: ((b + 3) % 10) + 1, chi: b },
          ],
          { monthChi: 4, natalStems: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }
        );
        texts.push(...r.stems.map((x) => x.text), ...r.branches.map((x) => x.text));
        texts.push(...r.branches.map((x) => x.kind));
      }
    }
    // Triads (frames) too.
    for (const tri of [
      [3, 6, 9],
      [2, 8, 11],
      [12, 1, 2],
      [3, 7, 11],
      [3, 6, 9, 12],
    ]) {
      const r = scanInteractions(natalFromChis(tri), {});
      texts.push(...r.branches.map((x) => `${x.kind} ${x.text}`));
    }
    // A full rendered chart.
    texts.push(
      formatBaziResultV2(
        computeChartV2(
          baseInput({ ngaySinh: 10, thangSinh: 5, namSinh: 2026, gioSinh: 12 })
        )
      )
    );
    expect(texts.join("\n").match(FORBIDDEN_VOCAB)).toBeNull();
  });

  test("Dần-Tỵ hại emits Tương Hại", () => {
    const { branches } = scanInteractions(natalFromChis([3, 6]), {});
    const hai = branches.find((b) => b.kind === "Tương Hại");
    expect(hai).toBeDefined();
    expect(hai!.text).toMatch(/hại/);
    expect(hai!.text).toContain("Dần hại Tỵ");
  });

  test("Mão-Tuất non-transforming Lục Hợp is LỤC_HỢP_BÁN; Tỵ-Hợi style kho label gone", () => {
    const { branches } = scanInteractions(natalFromChis([4, 11]), {});
    const hop = branches.find((b) => b.kind === "Lục Hợp");
    expect(hop).toBeDefined();
    expect(hop!.text).toContain("LỤC_HỢP_BÁN");
  });

  test("Thìn-Tuất emits XUNG_KHAI_MỘ_KHỐ", () => {
    const { branches } = scanInteractions(natalFromChis([5, 11]), {});
    const x = branches.find((b) => b.kind === "Lục Xung");
    expect(x).toBeDefined();
    expect(x!.text).toContain("[XUNG_KHAI_MỘ_KHỐ]");
    expect(x!.text).not.toContain("XUNG_MỞ_TỨ_KHỐ");
  });

  test("Tam Hình: 2-of-3 emits none; full [3,6,9] emits one", () => {
    for (const pair of [
      [3, 6],
      [6, 9],
      [3, 9],
      [2, 8],
      [8, 11],
      [2, 11],
    ]) {
      const { branches } = scanInteractions(natalFromChis(pair), {});
      expect(branches.some((b) => b.kind === "Tam Hình")).toBe(false);
      expect(branches.some((b) => /Bán Tam Hình/.test(b.text))).toBe(false);
    }
    const full = scanInteractions(natalFromChis([3, 6, 9]), {});
    const th = full.branches.filter((b) => b.kind === "Tam Hình");
    expect(th).toHaveLength(1);
    expect(th[0].text).toContain("(P1/P2/P3)");
  });

  test("Tam Hình Vô Ân [12,3,6,9]: Tỵ-Thân overridden, Hợi-Dần stays LỤC_HỢP_BÁN", () => {
    const { branches } = scanInteractions(natalFromChis([12, 3, 6, 9]), {});
    expect(branches.some((b) => b.kind === "Tam Hình")).toBe(true);
    const hops = branches.filter((b) => b.kind === "Lục Hợp");
    const tyThan = hops.find((b) => b.text.startsWith("Tỵ-Thân") || b.text.startsWith("Thân-Tỵ"));
    const danHoi = hops.find((b) => b.text.startsWith("Hợi-Dần") || b.text.startsWith("Dần-Hợi"));
    expect(tyThan).toBeDefined();
    expect(tyThan!.text).toContain("Tam Hình Vô Ân lấn át Lục Hợp");
    expect(danHoi).toBeDefined();
    expect(danHoi!.text).toContain("LỤC_HỢP_BÁN");
    expect(danHoi!.text).not.toContain("lấn át");
  });

  test("Tự Hình: single Ngọ → none; two Ngọ pillars → Tự Hình Ngọ-Ngọ", () => {
    const one = scanInteractions(natalFromChis([7, 1, 2]), {});
    expect(one.branches.filter((b) => b.kind === "Tự Hình")).toHaveLength(0);
    const two = scanInteractions(natalFromChis([7, 1, 7]), {});
    const th = two.branches.filter((b) => b.kind === "Tự Hình");
    expect(th).toHaveLength(1);
    expect(th[0].text).toContain("Tự Hình Ngọ-Ngọ");
    expect(th[0].text).toContain("(P1/P3)");
  });

  test("Tam Hội / Tam Hợp full texts include pillar keys; Bán/Củng hợp per pair with keys", () => {
    const hoi = scanInteractions(natalFromChis([3, 4, 5]), {});
    const h = hoi.branches.find((b) => b.kind === "Tam Hội");
    expect(h).toBeDefined();
    expect(h!.text).toContain("(P1/P2/P3)");

    const hop = scanInteractions(natalFromChis([3, 7, 11]), {});
    const t = hop.branches.find((b) => b.kind === "Tam Hợp");
    expect(t).toBeDefined();
    expect(t!.text).toContain("(P1/P2/P3)");
    expect(hop.branches.some((b) => b.kind === "Bán hợp" || b.kind === "Củng hợp")).toBe(false);

    const ban = scanInteractions(natalFromChis([3, 7]), {});
    const b = ban.branches.find((x) => x.kind === "Bán hợp");
    expect(b).toBeDefined();
    expect(b!.text).toContain("(P1/P2)");
    const cung = scanInteractions(natalFromChis([3, 11]), {});
    expect(cung.branches.some((x) => x.kind === "Củng hợp")).toBe(true);
  });

  test("No truncation + priority ordering with >10 branch hits including P3 xung", () => {
    const pillars: SP[] = [
      { key: "P1", can: 1, chi: 1 }, // Tý
      { key: "P2", can: 2, chi: 2 }, // Sửu
      { key: "P3", can: 3, chi: 7 }, // Ngọ
      { key: "P4", can: 4, chi: 4 }, // Mão
      { key: "Đại vận", can: 5, chi: 8, dynamic: true }, // Mùi
      { key: "Lưu niên", can: 6, chi: 10, dynamic: true }, // Dậu
      { key: "Nguyệt vận", can: 7, chi: 11, dynamic: true }, // Tuất
      { key: "Nhật vận", can: 8, chi: 12, dynamic: true }, // Hợi
      { key: "Thời vận", can: 9, chi: 1, dynamic: true }, // Tý
    ];
    const { branches } = scanInteractions(pillars, { dynamicOnly: true, monthChi: 2 });
    expect(branches.length).toBeGreaterThan(10);
    // P3 (Ngọ) xung Tý (P1 not dynamic → only with Thời vận Tý)
    expect(
      branches.some((b) => b.kind === "Lục Xung" && b.pillars.includes("P3"))
    ).toBe(true);

    const prio: Record<string, number> = {
      "Tam Hội": 1, "Tam Hợp": 2, "Lục Xung": 3, "Tam Hình": 4, "Nhị Hình": 5,
      "Tự Hình": 6, "Lục Hợp": 7, "Bán hợp": 8, "Củng hợp": 9, "Tương Hại": 10, "Tương Phá": 11,
    };
    const ranks = branches.map((b) => prio[b.kind] ?? 99);
    expect(ranks.every((r) => r !== 99)).toBe(true);
    expect([...ranks].sort((x, y) => x - y)).toEqual(ranks);
    const lastXung = ranks.lastIndexOf(3);
    const firstHai = ranks.indexOf(10);
    const firstPha = ranks.indexOf(11);
    if (firstHai >= 0) expect(lastXung).toBeLessThan(firstHai);
    if (firstPha >= 0) expect(lastXung).toBeLessThan(firstPha);
  });

  test("Formatter emits every dynamic branch/stem interaction (no slice(0,8))", () => {
    const chart = computeChartV2(
      baseInput({
        ngaySinh: 15,
        thangSinh: 6,
        namSinh: 1990,
        gioSinh: 10,
        namXemDaiVan: 2024,
        namXemTieuVan: 2024,
        thangLuuNguyet: 5,
        ngayLuuNhat: 10,
        gioThoiVan: 14,
      })
    );
    const text = formatBaziResultV2(chart);
    const s = chart.dynamicSlices[0];
    for (const x of [...s.stemInteractions, ...s.branchInteractions]) {
      expect(text).toContain(x.text);
    }
    // Dynamic hour pillar carries its hour-gate label.
    const tv = text.split("\n").find((l) => l.includes("3.5. Trụ Thời Vận"));
    expect(tv).toBeDefined();
    expect(tv!).toContain("13:00-14:59");
  });

  test("Scorched earth: water stem rescues Tuất root; no water → Tuất excluded with warning", () => {
    const keys = ["P1", "P2", "P3", "P4"];
    // Fire frame Dần-Ngọ-Tuất + Thân, with a Thủy stem (Quý) present → NOT scorched.
    const wet = analyzeStemRoots(7, [3, 7, 11, 9], [10, 7, 7, 3], keys, new Set());
    expect(wet.label).toContain("Tuất-P3");
    expect(wet.warnings.join("")).not.toContain("TáoNhiệt");

    // Same hot frame with no water → scorched: Tuất excluded, warning names branch+pillar.
    const dry = analyzeStemRoots(7, [3, 7, 11, 4], [3, 3, 7, 4], keys, new Set());
    expect(dry.label).not.toContain("Tuất");
    expect(dry.warnings).toContain("[Tuất-P3:TáoNhiệtBấtTrợKim]");
  });

  test("noiTruRelation sinh/tiết are distinguished", () => {
    expect(noiTruRelation(3, 3)).toBe("TươngSinh(Chi sinh Can)"); // Bính Hỏa / Dần Mộc
    expect(noiTruRelation(6, 10)).toBe("TiếtKhí(Can sinh Chi)"); // Kỷ Thổ / Dậu Kim
    expect(noiTruRelation(1, 3)).toBe("ĐồngKhí");
    expect(noiTruRelation(1, 5)).toBe("CáiĐầu(Can khắc Chi)");
    expect(noiTruRelation(5, 3)).toBe("TiệtCước(Chi khắc Can)");
  });

  test("Decade-only: onlyDecade + namXemDaiVan → 1 Trụ Động, no Tiểu Vận", () => {
    const text = formatBaziResultV2(
      computeChartV2(
        baseInput({
          ngaySinh: 15,
          thangSinh: 6,
          namSinh: 1990,
          gioSinh: 10,
          onlyDecade: true,
          namXemDaiVan: 2030,
        })
      )
    );
    expect(text).toContain("(1 Trụ Động)");
    expect(text).toContain("3.1. Trụ Đại Vận");
    expect(text).not.toContain("3.2. Trụ Tiểu Vận");
    expect(text).not.toContain("3.3.");
  });

  test("Decade before start is not faked; beyond decade 9 computed dynamically", () => {
    const early = computeChartV2(
      baseInput({
        ngaySinh: 15,
        thangSinh: 6,
        namSinh: 1990,
        gioSinh: 10,
        onlyDecade: true,
        namXemDaiVan: 1991,
      })
    );
    expect(early.dynamicSlices[0].daiVan).toBeUndefined();

    const late = computeChartV2(
      baseInput({
        ngaySinh: 15,
        thangSinh: 6,
        namSinh: 1990,
        gioSinh: 10,
        onlyDecade: true,
        namXemDaiVan: 2150,
      })
    );
    expect(late.dynamicSlices[0].daiVan).toBeDefined();
  });

  test("Ngũ Hợp: P3 pair carries the Day-Master hợp-hóa verdict", () => {
    const { stems } = scanInteractions(
      [
        { key: "P1", can: 3, chi: 1 },
        { key: "P2", can: 1, chi: 3 },
        { key: "P3", can: 6, chi: 5 },
      ],
      { monthChi: 3, natalStems: [3, 1, 6], dmHopHoaVerdict: "HỢP_BÁN_BẤT_HÓA" }
    );
    const hop = stems.find((s) => s.kind === "Ngũ Hợp");
    expect(hop).toBeDefined();
    expect(hop!.text).toContain("[HỢP_BÁN_BẤT_HÓA]");
  });

  test("Ngũ Hợp: Section I verdict === Section II bracket for every static P3 pair", () => {
    let checked = 0;
    let p2p3 = 0;
    const start = Date.UTC(2000, 0, 1);
    for (let k = 0; k < 730 && p2p3 < 10; k++) {
      const d = new Date(start + k * 86400000);
      const chart = computeChartV2(
        baseInput({
          ngaySinh: d.getUTCDate(),
          thangSinh: d.getUTCMonth() + 1,
          namSinh: d.getUTCFullYear(),
        })
      );
      const hops = chart.staticStemInteractions.filter(
        (s) => s.kind === "Ngũ Hợp" && s.pillars.includes("P3")
      );
      if (!hops.length) continue;

      const text = formatBaziResultV2(chart);
      const lines = text.split("\n");
      const sectionI = lines.find((l) => l.includes("Xét Nhật Chủ Hợp Hóa:"));
      const sectionII = lines.find((l) => l.includes("1. Tương tác Thiên Can:"));
      expect(sectionI).toContain(`Xét Nhật Chủ Hợp Hóa: ${chart.hopHoaVerdict}`);
      for (const h of hops) {
        expect(h.text).toContain(`[${chart.hopHoaVerdict}]`);
        expect(sectionII).toContain(h.text);
        checked++;
        if (h.pillars.includes("P2")) p2p3++;
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(p2p3).toBeGreaterThan(0);
  });

  test("ymdFromJdUtc rounds to nearest minute and rolls over the day boundary", () => {
    const localToUtc = (y: number, m: number, d: number, h: number, mi: number, sec: number) =>
      jdFromYmdHms(y, m, d, h, mi, sec) - 7 / 24;

    const roll = ymdFromJdUtc(localToUtc(2024, 3, 10, 23, 59, 45), 7);
    expect(roll).toEqual({ year: 2024, month: 3, day: 11, hour: 0, minute: 0 });

    const stay = ymdFromJdUtc(localToUtc(2024, 3, 10, 23, 59, 10), 7);
    expect(stay).toEqual({ year: 2024, month: 3, day: 10, hour: 23, minute: 59 });

    const exact = ymdFromJdUtc(localToUtc(2024, 12, 31, 23, 59, 59), 7);
    expect(exact).toEqual({ year: 2025, month: 1, day: 1, hour: 0, minute: 0 });
  });
});
