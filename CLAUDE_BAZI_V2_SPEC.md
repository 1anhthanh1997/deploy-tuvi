# TECHNICAL SPECIFICATION FOR CLAUDE: MINDTY BAZI ENGINE V2 (NON-DESTRUCTIVE PARALLEL UPGRADE)

## 0. ROLE, WORKSPACE CONTEXT & STRICT NON-DESTRUCTIVE GUARDRAILS
You are upgrading the BaZi calculation and AGI text-formatting engine inside `tuvi-server/` (branch `main`, Node.js + Express + TypeScript with `"strict": true` in `tsconfig.json` and `ts-jest` in `jest.config.js`).

### CRITICAL SAFETY RULES (ZERO PRODUCTION REGRESSION & ZERO HARDCODED DEFAULTS):
1. **DO NOT MODIFY OR DELETE LEGACY FILES:** Keep `src/utils/helper/batTu.js`, `src/utils/helper/batTuTemplate.js`, `src/utils/helper/amDuong.js`, and existing endpoints (`/api/get-bazi-result`, `/api/get-bazi-data`, `/api/get-horoscope-result`, `/api/get-horoscope-chart`, `/api/get-start-decade`) **100% untouched** so existing production traffic and legacy tests experience zero breaking changes.
2. **ZERO HARDCODED PERSONAL FALLBACKS:** Never hardcode any sample person name, birth year, or fallback profile data anywhere in the codebase. Validate required inputs cleanly.
3. **ISOLATED STRICT TYPESCRIPT MODULE (`src/utils/baziV2/`):** Implement all new V2 logic in clean, self-contained, strictly-typed TypeScript (`.ts`) files inside `src/utils/baziV2/` so both `ts-node` and `ts-jest` (`^.+\\.tsx?$`) compile and test them natively without changing `jest.config.js`:
   - `src/utils/baziV2/baziSolarTerms.ts` - High-precision astronomical 24 Solar Terms solver (unlimited years, `< 1 min` accuracy, cached per year).
   - `src/utils/baziV2/baziDictionary.ts` - Classical Tu Binh lookup tables (Ten Gods, Pure Hidden Stems, 60 Jiazi intra-pillar relations, 4 Vaults, Stems/Branches interactions). **100% ZERO Tu Vi (`lapDiaBan`/`thapNhiCung`), ZERO Than Sat, ZERO 12 Truong Sinh, ZERO Nap Am Ten Gods.**
   - `src/utils/baziV2/baziEngineV2.ts` - Core pillar calculation (`Da Ty` vs. `Tao Ty`, Solar-Term Year/Month/Decade/Dynamic pillars, Root analysis with Scorched-Earth exception, 4-Gate Day Master Transformation, deterministic combination/clash verdicts).
   - `src/utils/baziV2/baziFormatterV2.ts` - Compact `AGI Profile V2` text renderer (single-slice and multi-slice deduplicated batch mode with `[SYS_CLOCK: DD/MM/YYYY]`).
   - `src/utils/baziV2/__tests__/baziV2.test.ts` - Jest acceptance suite verifying astronomical boundaries and interaction mechanics using purely synthetic test inputs.
4. **ADDITIVE PARALLEL ROUTES ONLY:** Wire up two new parallel endpoints in `src/utils/constants/apiConfig.ts`, `src/routes/horoscope.routes.ts`, `src/controllers/horoscope.controller.ts`, and `src/services/horoscope.service.ts`:
   - `GET /api/get-bazi-result-v2` - Accepts the exact same query parameters as `/api/get-bazi-result` (plus optional `phutsinh`), returning `{ baziResult: string }`.
   - `POST /api/get-bazi-batch-v2` - Accepts typed `BatchBaziRequestBody` for multi-timeframe queries without repeating static chart text, returning `{ baziResult: string }`.

---

## STEP 1: VERIFY & REPORT LEGACY BUGS BEFORE CODING
First, inspect `src/utils/helper/batTu.js`, `src/utils/helper/batTuTemplate.js`, `src/utils/helper/getMainInfo.js`, and `src/services/horoscope.service.ts`, and briefly confirm to the developer these 6 concrete defects in the legacy implementation (which V2 must completely eliminate):
1. **Wrong Year Pillar (`P1`) around Lap Xuan (`batTu.js` ~L1052-1082):** `canNam`/`chiNam` use Lunar Year `amLich[2]` from `S2L()` (Lunar New Year Tet) instead of `Lap Xuan`, and `getChiThangBatTu` (~L977) ignores `startTime` hours/minutes and fails if `duongLich === false` (`amlich=on` compares lunar day/month directly against solar `startDate`).
2. **Wrong Dynamic Annual/Monthly Pillars (`batTu.js` ~L1121-1168):** `tieuVan` and `nguyetVan` use Lunar calendar month/year (`S2L`) instead of Solar Terms (`Tiet Khi`), causing wrong pillars in early January (between Tieu Han and Tet) and during Lunar leap-month years.
3. **Major Luck Start Bug Across Dec/Jan Year Boundary (`batTu.js` ~L657-685 & L1095):** When `nextTietIndex` wraps from December (`11`) to January (`0`) or vice versa, `calculateDaysBetween` passes `baseInfo.namSinh` for both dates (`~344 days / 3 = ~114 age`), and `ageStartDecade + namSinh - 1` can place Decade 1 before the birth year. Also `tiet.json` crashes outside `1939-2030`.
4. **Falsy `0` Hour Bug & Crash on Missing Birth Hour + `giothoivan` (`horoscope.service.ts` ~L258, `getMainInfo.js` ~L474, `batTu.js` ~L1131):** `parseInt(giosinh) || 1` turns `0` (`00:00` Tao Ty) into `1`; when `boTruGio=true` and `giothoivan=14`, skipping `getHoroscopeInfo` leaves `gioThoiVan` unconverted (`14` instead of `1..12`), crashing `diaChi[baseInfo.gioThoiVan].id`.
5. **Missing `nhatVan` (`3.4`) & `thoiVan` (`3.5`) in Dynamic Interactions (`batTuTemplate.js` ~L7028-7036):** `getDynamicInteractions` only receives `daiVan, tieuVan, nguyetVan`, blinding daily/hourly interaction readings, and omits `collectPartialTamHinh` (~L6937) and the 6 non-clashing Stem Controls (`Giap khac Mau`, etc.).
6. **Unnecessary Tu Vi Overhead & Token Bloat:** `getBaziText` runs full Purple Star (`lapDiaBan`) on every BaZi call and `batTuTemplate.js` loads ~6,000 lines of unused dead template text while leaving `(tu kiem tra xem co hop Hoa khong)` unresolved.

---

## STEP 2: ASTRONOMICAL & CALENDAR SPECIFICATIONS (`baziSolarTerms.ts` & `baziEngineV2.ts`)

### 2.1. Input Normalization & Lunar-to-Solar Conversion
- Parse numeric query params safely (`parseOptionalInt`: treat `undefined`, `null`, `""` as `undefined`, NEVER use `||` on `0` so `giosinh=0` and `giothoivan=0` are preserved as integer `0`).
- `boTruGio` is `true` if `boTruGio` param is `"on" | "true" | "1" | true` OR `giosinh` is `undefined`.
- Default `timeZone = 7`, `phutSinh = 30` (if `phutsinh` not provided), `birthClockHour = boTruGio ? 12 : giosinh`.
- If `duongLich === false` (`amlich === "on"`), convert `(ngaySinh, thangSinh, namSinh)` to Gregorian Solar `(solarD, solarM, solarY)` first using `LunarDate` from `@nghiavuive/lunar_date_vi` (already in `package.json`).

### 2.2. High-Precision Solar Terms Solver (`baziSolarTerms.ts`)
Compute the exact UTC Julian Day (`jdUtc`) of the 12 *Jie* (`Tiet`) boundaries for any Gregorian year (`1800-2200+`), cached in a `Map<number, SolarTermEntry[]>`:
- **12 Monthly Jie Targets (Apparent Geocentric Solar Ecliptic Longitude `lambda`):**
  1. Month 1 (`Tieu han`): `285.0deg` -> BaZi Month Branch = `Suu (2)`
  2. Month 2 (`Lap xuan`): `315.0deg` -> BaZi Month Branch = `Dan (3)` *(switches BaZi Year Pillar!)*
  3. Month 3 (`Kinh trap`): `345.0deg` -> BaZi Month Branch = `Mao (4)`
  4. Month 4 (`Thanh minh`): `15.0deg` -> BaZi Month Branch = `Thin (5)`
  5. Month 5 (`Lap ha`): `45.0deg` -> BaZi Month Branch = `Ty (6)`
  6. Month 6 (`Mang chung`): `75.0deg` -> BaZi Month Branch = `Ngo (7)`
  7. Month 7 (`Tieu thu`): `105.0deg` -> BaZi Month Branch = `Mui (8)`
  8. Month 8 (`Lap thu`): `135.0deg` -> BaZi Month Branch = `Than (9)`
  9. Month 9 (`Bach lo`): `165.0deg` -> BaZi Month Branch = `Dau (10)`
  10. Month 10 (`Han lo`): `195.0deg` -> BaZi Month Branch = `Tuat (11)`
  11. Month 11 (`Lap dong`): `225.0deg` -> BaZi Month Branch = `Hoi (12)`
  12. Month 12 (`Dai tuyet`): `255.0deg` -> BaZi Month Branch = `Ty (1)`
- **Meeus Ch. 25 Apparent Solar Longitude Formula (`jde = jdUtc + deltaTDays(year)`):**
  - `deltaTDays(year) = (62.92 + 0.32217 * (year - 2000) + 0.005589 * (year - 2000)^2) / 86400`
  - `T = (jde - 2451545.0) / 36525.0`
  - `L0 = 280.4664567 + 36000.76982779 * T + 0.0003032028 * T^2`
  - `M = 357.5291092 + 35999.0502909 * T - 0.0001537 * T^2` (convert to radians `mRad`)
  - `C = (1.914602 - 0.004817 * T - 0.000014 * T^2) * sin(mRad) + (0.019993 - 0.000101 * T) * sin(2 * mRad) + 0.000289 * sin(3 * mRad)`
  - Planetary & Lunar perturbations (`dLamArcsec`):
    `4.838 * cos(rad(351.52 + 22518.4428 * T)) + 5.526 * cos(rad(253.14 + 45036.8857 * T)) + 7.208 * cos(rad(157.23 + 32964.4673 * T)) + 6.454 * sin(rad(297.85 + 445267.1117 * T)) + 6.40 * sin(rad(252.08 + 20.19 * T)) + 2.731 * cos(rad(42.43 + 65928.9346 * T)) + 1.80 * cos(rad(90.0 + 33718.14 * T))`
  - `omega = 125.04 - 1934.136 * T`
  - `lambda = ((L0 + C + dLamArcsec / 3600.0 - 0.00569 - 0.00478 * sin(rad(omega))) % 360 + 360) % 360`
  - Solve `lambda(jdUtc + deltaT) = targetDeg` starting from the 6th day of `month` in `year` via 12 Newton-Raphson steps: `diff = (((targetDeg - lam) % 360) + 540) % 360 - 180`; `jdUtc += diff / 0.98564736`.

### 2.3. Four Pillars, `Da Ty` vs. `Tao Ty`, and 9 Major Luck Pillars
1. **Year Pillar (`P1`):** Compare `birthJdUtc = jdFromYmdHms(solarY, solarM, solarD, birthClockHour, birthMinute) - timeZone / 24` against `Lap xuan` (`month 2`) of `solarY`:
   - `baziYear = birthJdUtc < lapXuanCurr.jdUtc ? solarY - 1 : solarY`
   - `canNam = (((baziYear - 4) % 10) + 10) % 10 + 1` (`1=Giap .. 10=Quy`)
   - `chiNam = (((baziYear - 4) % 12) + 12) % 12 + 1` (`1=Ty .. 12=Hoi`)
2. **Month Pillar (`P2`):** Build a continuous 14-term UTC array `[Dec(solarY - 1), ...Jan..Dec(solarY), Jan(solarY + 1)]`. Find `i` where `window[i].jdUtc <= birthJdUtc < window[i + 1].jdUtc`:
   - `currentJie = window[i]`, `nextJie = window[i + 1]`, `chiThang = currentJie.baziChiIndex`.
   - Five-Tiger Month Stem (`Ngu Ho Don`): `canDan = (((canNam - 1) % 5) * 2 + 2) % 10 + 1`; `offset = (chiThang - 3 + 12) % 12`; `canThang = ((canDan - 1 + offset) % 10) + 1`.
   - If `boTruGio === true` and `(solarY, solarM, solarD)` equals the local calendar date (`jdUtc + timeZone/24`) of `currentJie` or `nextJie`, record `boundaryNote = "<Ten Tiet> (HH:MM)"`.
3. **Day Pillar (`P3`) & `Da Ty` / `Tao Ty` Separation (`P4`):**
   - Gregorian Julian Day integer `jd = jdFromDate(solarD, solarM, solarY)`:
     `canNgay = ((jd + 9) % 10) + 1`, `chiNgay = ((jd + 1) % 12) + 1`.
   - **Tao Ty (`rawHour === 0`, 00:00-00:59):** `chiGio = 1 (Ty)`, Day Pillar stays `(canNgay, chiNgay)`, Five-Rat (`Ngu Thu Don`) uses `baseDayCan = canNgay`. Label: `"Tao Ty (00:00-00:59)"`.
   - **Da Ty (`rawHour === 23`, 23:00-23:59 - *Nhat bat hoan, Thoi hoan*):** Day Pillar **MUST REMAIN `(canNgay, chiNgay)` of that calendar date** (DO NOT advance `ngaySinh` to the next day!), `chiGio = 1 (Ty)`, and Five-Rat Hour Stem uses **next day's stem** `baseDayCan = (canNgay % 10) + 1`. Label: `"Da Ty (23:00-23:59 - giu Tru Ngay, doi Can Gio)"`.
   - **Standard Hours (`1..22`):** `chiGio = Math.floor((rawHour + 1) / 2) + 1` (`1..2 -> 2 Suu`, ..., `21..22 -> 12 Hoi`), `baseDayCan = canNgay`.
   - Five-Rat formula: `canTy = (((baseDayCan - 1) % 5) * 2) + 1`; `canGio = ((canTy - 1 + (chiGio - 1)) % 10) + 1`.
4. **9 Major Luck Decades (`Dai Van`) & Current 10 Annuals (`Tieu Van`):**
   - `amDuongNam = (canNam % 2 === 1) ? 1 : -1`; `genderSign = (gioiTinh === 1) ? 1 : -1`; `direction = amDuongNam * genderSign` (`+1` forward, `-1` backward).
   - `diffDays = direction === 1 ? (nextJie.jdUtc - birthJdUtc) : (birthJdUtc - currentJie.jdUtc)` (always positive `0..31` days across year boundaries!).
   - `ageStartDecade = Math.max(1, Math.round(Math.max(0, diffDays) / 3))`; `yearStartDecade = solarY + ageStartDecade`.
   - Generate 9 Decades (`index = 1..9`), stepping `(canThang, chiThang)` by `direction * index`, spanning `yearStart .. yearStart + 9`.
   - System Clock (`sysClock`): Current date in Vietnam time (`UTC+7`). Resolve `currentDaiVan` for `sysClock.year` (if `sysClock.year < yearStartDecade`, `decadeIndex = 0`) and `tieuVanList` (the 10 years inside `currentDaiVan`, using mid-year Solar BaZi year stem-branch).
5. **Dynamic Timeframe Slices (`3.1..3.5`):**
   - `daiVan`: Resolved for `namXemDaiVan || namXemTieuVan`.
   - If `!onlyDecade && namXemTieuVan`:
     - If neither `thangLuuNguyet` nor `ngayLuuNhat` is given (year-only query): `tieuVan` = post-Lap Xuan pillar of `namXemTieuVan` (evaluate at `15/06/namXemTieuVan`).
     - If `thangLuuNguyet` (and optionally `ngayLuuNhat`, `gioThoiVan`) is given: evaluate `resolveSolarBaziYearMonth` at `(namXemTieuVan, thangLuuNguyet, ngayLuuNhat || 15, gioThoiVan ?? 12, 30, timeZone)` so both `tieuVan` and `nguyetVan` follow exact Solar Terms!
     - If `ngayLuuNhat && thangLuuNguyet`: compute `nhatVan` via JDN and (when `gioThoiVan !== undefined`) `thoiVan` via the exact `Da Ty / Tao Ty` rule above.

---

## STEP 3: CLASSICAL BAZI METAPHYSICS RULES (`baziDictionary.ts` & `baziEngineV2.ts`)

### 3.1. Exact Terminology & Pure Hidden Stems (`Tang Can Chinh Tong`)
- Always spell Branch 6 as **`"Ty"`** everywhere (never mix variants).
- **Ten Gods (`Thap Than`):** `Ty Kien`, `Kiep Tai`, `Thuc Than`, `Thuong Quan`, `Chinh Tai`, `Thien Tai`, `Chinh Quan`, **`That Sat`** (never `"Thien Quan"`), `Chinh An`, **`Kieu Than`** (never `"Thien An"`). Attach Ten God to **every Stem** AND **every Branch** (using the Branch's primary `Ban khi` stem) across Natal, 9 Decades, 10 Annuals, and Dynamic Pillars.
- **Pure Hidden Stems (`[Ban, Trung, Du]` - DO NOT add impure stems to Ty/Mao/Dau):**
  - `Ty (1)`: `[Quy(Ban)]`
  - `Suu (2)`: `[Ky(Ban), Quy(Trung), Tan(Du)]` - tag `ThapTho-KimKho`
  - `Dan (3)`: `[Giap(Ban), Binh(Trung), Mau(Du)]`
  - `Mao (4)`: `[At(Ban)]`
  - `Thin (5)`: `[Mau(Ban), At(Trung), Quy(Du)]` - tag `ThapTho-ThuyKho`
  - `Ty (6)`: `[Binh(Ban), Canh(Trung), Mau(Du)]`
  - `Ngo (7)`: `[Dinh(Ban), Ky(Trung)]`
  - `Mui (8)`: `[Ky(Ban), Dinh(Trung), At(Du)]` - tag `TaoTho-MocKho`
  - `Than (9)`: `[Canh(Ban), Nham(Trung), Mau(Du)]`
  - `Dau (10)`: `[Tan(Ban)]`
  - `Tuat (11)`: `[Mau(Ban), Tan(Trung), Dinh(Du)]` - tag `TaoTho-HoaThoKho`
  - `Hoi (12)`: `[Nham(Ban), Giap(Trung)]`

### 3.2. Exposure (`Thau/Tang`), Rooting (`ThucThau/HuThau`), Scorched Earth & 60 Jiazi
1. **Hidden Stem Exposure Status:** For each hidden stem in Natal Pillars: if that exact stem appears in Natal Stems `{P1..P4}` -> `DaThau`; else if `boTruGio === true` -> `ChuaThauTren3Tru`; else -> `PhucTang`. On Dynamic Pillars, if a dynamic stem matches an unexposed Natal hidden stem, append `[DanThau_TangCan_Goc]`.
2. **Cross-Chart Stem Rooting (`analyzeStemRoots`):** For any Natal Stem, scan all Natal Branches `{P1..P4}` for hidden stems of the **same Five Element**:
   - **Scorched-Earth Exception (`Tao tho tao Kim`):** When checking Metal stems (`Canh, Tan`), if the natal chart forms a Fire frame (`Dan-Ngo-Tuat` or `Ty-Ngo-Mui`) OR has `>= 4` Fire/Hot-Earth tokens (`Binh, Dinh, Ty, Ngo, Mui, Tuat, Dan`) AND **zero** Water/Wet-Earth tokens (`Nham, Quy, Hoi, Ty, Thin, Suu`), `Ty` and `Tuat` cannot root Metal - exclude them from valid roots and append `[Tuat/Ty:TaoNhietBatTroKim]`.
   - **Single-Root Clash Warning:** If a stem has `=== 1` valid root and that branch is involved in a Natal `Luc Xung`, append `[CANH BAO: Doc can bi xung dong]`.
   - Format strictly using template `ThucThau(goc: <Chi>-<PillarKey>(<Ban|Trung|Du>), ...)` or `HuThau(0 goc)`.
3. **60 Jiazi Intra-Pillar Relation (`Noi tru`):** Compare Stem vs. Branch main element within the same pillar: `DongKhi` (same), `TuongSinh` (one births the other), `CaiDau(Can khac Chi)`, `TietCuoc(Chi khac Can)`.
4. **Static Load Summary:** Report Day Master root tier (`VO_CAN` / `DON_CAN` / `DA_CAN`), Natal Seal roots (`AnCan_Tinh`), and Natal support count (`An + Ty/Kiep` tokens exposed or main-branch -> `>= 2`: `DA_DU_NEN_TAI_TAI`, `< 2`: `NEN_TAI_MONG`).

### 3.3. Deterministic Combination & Interaction Verdicts (ZERO `"tu kiem tra xem co hop Hoa khong"`)
1. **4-Gate Day Master Transformation (`Xet Nhat Chu Hop Hoa` on Natal Chart):**
   - *Gate 1 (Adjacent & Uncontested):* `P3_Can` combines (`Giap-Ky->Tho, At-Canh->Kim, Binh-Tan->Thuy, Dinh-Nham->Moc, Mau-Quy->Hoa`) directly with `P2_Can` or `P4_Can`, and neither stem appears `>= 2` times across Natal Stems. (If partner is only at `P1_Can` -> `CACH_NGOI_BAT_HOA`; if `>= 2` -> `TRANH_HOP_BAT_HOA`; if no partner -> `KHONG_CO_CAN_HOP_TINH`).
   - *Gate 2 (Rootless DM & No Rooted Adjacent Seal):* `P3_Can` has `0` `Ban/Trung` roots across Natal Branches AND no adjacent (`P2/P4`) Seal (`An/Kieu`) stem with `>= 1` root. (Otherwise -> `HOP_TROI_BAT_HOA`).
   - *Gate 3 (Month Command Supports Transformed Element):* `P2_Chi` matches the transformed element, OR `P2_Chi` births the transformed element *(excluding `Mui, Tuat` when transforming to Metal!)* AND at least one Natal Stem exposes the transformed element. (Otherwise -> `HOP_TROI_BAT_HOA`).
   - *Gate 4 (Month Command Unbroken):* `P2_Chi` is not hit by Natal `Luc Xung` (except Earth-Earth clash when transforming to Earth).
   - Pass all 4 gates -> `CHAN_HOA_KHI_<HANH>` (or `GIA_HOA_KHI_<HANH>` if a minor `Du` root remains).
2. **Complete Stem & Branch Interaction Scanner (`scanInteractions`):**
   - **Stems:**
     - `Ngu Hop`: Output explicit verdict (`[TRANH_HOP_BAT_HOA]`, `[CACH_NGOI_BAT_HOA]`, `[HOP_DONG_TROI/DAN_KHI]`, `[DU_KHI_TRO_HOA_<HANH>]`, or `[HOP_TROI_BAT_HOA]`).
     - `Thien Can Xung` (4 pairs): `Giap-Canh, At-Tan, Binh-Nham, Dinh-Quy`.
     - `Thien Can Khac` (6 non-clashing directional pairs): `Giap khac Mau, At khac Ky, Binh khac Canh, Dinh khac Tan, Mau khac Nham, Ky khac Quy`.
   - **Branches:**
     - Full 3-branch sets: `Tam Hoi`, `Tam Hop`, `Tam Hinh` (`Dan-Ty-Than: Tam hinh vo an`, `Suu-Mui-Tuat: Tam hinh y the`).
     - 2-branch partial frames (only when the full 3-branch set is absent): `Ban hop` (includes cardinal `Ngo/Dau/Ty/Mao`) and `Cung hop` (lacks cardinal).
     - Pairs: `Luc Hop` (verdicts: `[Tam Hinh Vo An lan at Luc Hop]` when `Dan-Ty-Than` is complete, `[TRANH_HOP_BAT_HOA]`, `[HOP_HOA_<HANH>]` when Month matches & stem exposed, `[HOP_DONG_KHO_<KHO>_BAT_HOA]` for `Ty-Suu/Mao-Tuat/Thin-Dau/Ngo-Mui`, else `[LUC_HOP_TROI_BAT_HOA]`), `Am Hop` (`Mao-Than, Dan-Suu, Ngo-Hoi`), `Luc Xung` (append `[XUNG_MO_TU_KHO]` on `Thin-Tuat` and `Suu-Mui`), `Tuong Xuyen`, `Nhi Hinh` (`Ty-Mao`), **`Ban Tam Hinh`** (both static AND dynamic when 2 of 3 `Tam Hinh` branches appear!), `Tu Hinh` (`Thin, Ngo, Dau, Hoi`), `Tuong Pha`.
   - **Dynamic Filter:** In dynamic slice scanning, include **all active dynamic pillars (`Dai van`, `Luu nien`, `Nguyet van`, `Nhat van`, `Thoi van`)** and keep only interactions involving at least one dynamic pillar. Also pre-scan each of the 9 Decades (`DV1..DV9`) against the 4 Natal Pillars in Section III.1!

---

## STEP 4: COMPACT OUTPUT FORMAT (`baziFormatterV2.ts`) & BATCH ENDPOINT

### 4.1. Exact Text Layout (`GET /api/get-bazi-result-v2` & `POST /api/get-bazi-batch-v2`)
Render compact, high-density structured text (no trailing spaces, 2-space indents):

```text
[SYS_CLOCK: DD/MM/YYYY]
I. BaZi Tinh cua [Mr./Ms.<HoTen>-<NamSinh>]
  - Dinh danh & Cong: Gioi tinh: NAM/NU | Sinh Duong lich: DD/MM/YYYY | Tuoi tai <SysYear>: <Age> | Hour_Gate: FULL_8_CHARS (hoac MISSING_6_CHARS)
  - Cot loi Nhat Chu: <CanNgay> (<NguHanh>) | Can Nhat Chu: <ThucThau/HuThau> (<VO_CAN/DON_CAN/DA_CAN>) | Nen tai Tai tinh: <DA_DU_NEN_TAI_TAI/NEN_TAI_MONG> | Xet Nhat Chu Hop Hoa: <PhanQuyet4Cong>
  - 1. Tru Nam (P1): <Can Chi> | Can: <Can>=<ThapThan> [<ThucThau/HuThau>] | Chi: <Chi>=<ThapThanChi>[(NhanKho)] [Tang: <CanTang(Ban/Trung/Du:ThapThan-DaThau/PhucTang)>, ...] | Noi tru: <Nhan60HoaGiap>
  - 2. Tru Thang (P2): ...
  - 3. Tru Ngay (P3): ...
  - 4. Tru Gio (P4): ... (hoac KHUYET GIO SINH [Luu y giao tiet neu co])

II. Quan he tuong tac phat sinh trong BaZi Tinh cua [...]
  - 1. Tuong tac Thien Can: ...
  - 2. Tuong tac Dia Chi: ...

III. BaZi Dong cua [...]
  1. Dai Van trinh cuoc doi (9 Dai van):
    - Dai van 1..9 [HIEN TAI neu trung]: <Can Chi> (<Start> - <End>) | Can: <Can>=<ThapThan> | Chi: <Chi>=<ThapThanChi> | Tac dong goc: <Tom P1..P4 tac tuong tat voi>
  2. Dai van hien tai: <Can Chi> (<Start> - <End>)
    - Danh sach 10 Tieu Van: <Can Chi> (<Year>:<ThapThanCan>/<ThapThanChi>); ...
  3. Ho so Dong tai [<NhanThoiGian>] (<N> Tru Dong):
    - 3.1. Tru Dai Van ...
    - 3.2. Tru Tieu Van/Luu Nien ...
    - 3.3. Tru Nguyet Van ...
    - 3.4. Tru Nhat Van ...
    - 3.5. Tru Thoi Van ...
    + Tuong tac Can dong: ...
    + Tuong tac Chi dong: ...
```

### 4.2. Multi-Slice Batch Deduplication Schema (POST `/api/get-bazi-batch-v2`)
Accept strictly-typed JSON body matching this TypeScript interface (zero hardcoded sample values):

```typescript
export interface DynamicSliceInput {
  namXemDaiVan?: number;
  namXemTieuVan?: number;
  thangLuuNguyet?: number;
  ngayLuuNhat?: number;
  gioThoiVan?: number; // 0..23 (0 = Tao Ty, 23 = Da Ty)
}

export interface BatchProfileInput {
  hoTen: string;
  ngaySinh: number;
  thangSinh: number;
  namSinh: number;
  gioSinh?: number;    // 0..23; omitted/undefined when boTruGio is true
  phutSinh?: number;   // 0..59; defaults to 30 if omitted
  gioiTinh: "nam" | "nu" | 1 | -1;
  duongLich?: boolean; // defaults to true (Solar)
  boTruGio?: boolean;  // defaults to false if gioSinh is provided
  timeZone?: number;   // defaults to 7
  slices?: DynamicSliceInput[];
}

export interface BatchBaziRequestBody {
  profiles: BatchProfileInput[];
}
```

For each profile in `profiles`, print `[SYS_CLOCK: DD/MM/YYYY]` once at the very top of the response, render Sections I, II, III.1, and III.2 EXACTLY ONCE per profile, and append `3.1. Ho so Dong tai [...]`, `3.2. Ho so Dong tai [...]` sequentially underneath without repeating Static or Macro sections.

---

## STEP 5: MANDATORY JEST ACCEPTANCE TEST SUITE (`src/utils/baziV2/__tests__/baziV2.test.ts`)
Write and run automated Jest tests using purely neutral synthetic labels (`"Test_Boundary_A"`, `"Test_Boundary_B"`) asserting ALL 5 astronomical & structural invariants below pass 100%, plus run `npx tsc --noEmit` and full `yarn test`:
1. **Lap Xuan vs. Lunar New Year Boundary Fix:**
   - Solar `06/02/2024 12:00` (after Lap Xuan `04/02/2024 15:27`, before Lunar New Year `10/02/2024`): MUST yield Year Giap Thin, Month Binh Dan, Day Canh Ty.
   - Solar `30/01/2025 12:00` (2nd day of Lunar New Year At Ty, BEFORE Lap Xuan `03/02/2025 21:10`): MUST still yield Year Giap Thin, Month Dinh Suu, Day Ky Hoi.
2. **Dec/Jan Year-Wrap Major Luck Fix:**
   - Male (`gioiTinh = 1`), Solar `20/12/2000 12:30` (Yang Metal Year Canh Thin -> forward count ~16.05 days across New Year to Tieu han `05/01/2001`): MUST yield `ageStartDecade === 5` (`yearStartDecade === 2005`), NEVER `> 100`.
3. **Tao Ty (`giosinh = 0`) vs. Da Ty (`giosinh = 23`) Separation:**
   - `10/05/2026`, `giosinh = 0` (Tao Ty): Day = Giap Than, Hour = Giap Ty.
   - `10/05/2026`, `giosinh = 23` (Da Ty): Day MUST remain Giap Than, Hour MUST switch to Binh Ty.
   - `11/05/2026`, `giosinh = 0` (Tao Ty): Day = At Dau, Hour = Binh Ty.
4. **Missing Birth Hour (`boTruGio = true`) + Dynamic nhatVan & thoiVan = 14 + Deterministic Verdicts:**
   - Must NOT throw any error; Hour_Gate MUST be `MISSING_6_CHARS`; Dynamic section MUST render both `3.4. Tru Nhat Van` and `3.5. Tru Thoi Van` and scan their dynamic interactions; output MUST contain 0 occurrences of `(tu kiem tra xem co hop Hoa khong)`, 0 occurrences of `"Thien An"` or `"Thien Quan"`, and 0 occurrences of `"Ti"`.
5. **Batch Endpoint Deduplication** (POST `/api/get-bazi-batch-v2` with 5 monthly slices for 1 synthetic profile):
   - `I. BaZi Tinh` MUST appear exactly once (`count === 1`), while `3.1.` through `3.5.` dynamic blocks appear 5 times, reducing character length by `> 60%` compared to concatenating 5 single calls.
