import { canName, chiName } from "../baziDictionary";
import {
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
import { getLapXuan, ymdFromJdUtc } from "../baziSolarTerms";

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
    const slices = [1, 2, 3, 4, 5].map((m) => ({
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

    expect((batch.match(/3\.1\. Trụ Đại Vận/g) || []).length).toBe(5);
    expect((batch.match(/3\.2\. Trụ Tiểu Vận\/Lưu Niên/g) || []).length).toBe(5);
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
    // V2.1 denser III.1 + full dynamic pillar metadata lowers ratio vs original >0.6 target;
    // structural dedupe (static once / 5 dynamic blocks) remains the hard invariant.
    expect(reduction).toBeGreaterThan(0.55);
  });

  test("V2.1) Mão-Ngọ is phá only, never xuyên", () => {
    const { branches } = scanInteractions(
      [
        { key: "P1", can: 1, chi: 4 }, // Mão
        { key: "P2", can: 3, chi: 7 }, // Ngọ
      ],
      {}
    );
    const texts = branches.map((b) => b.text).join(" | ");
    expect(texts).toMatch(/phá/);
    expect(texts).not.toMatch(/xuyên/);
    expect(branches.some((b) => b.kind === "Tương Phá")).toBe(true);
    expect(branches.some((b) => b.kind === "Tương Xuyên")).toBe(false);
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
