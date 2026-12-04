const express = require("express");
const path = require("path");
const moment = require("moment");
const app = express();
const port = 3000;

// Serve static files from the static directory
app.use("/static", express.static("static"));
app.use(express.json());

const { lapDiaBan } = require("./helper/lapDiaBan");
const LapThienBan = require("./helper/thienban");
const diaBan = require("./helper/diaBan");
const { getNextDay } = require("./helper/amDuong");
const { getBaziData } = require("./helper/batTu");

// Load BaZi V2 from sibling tuvi-server (TypeScript via ts-node)
const tuviServerRoot = path.join(__dirname, "../tuvi-server");
const tsNodePath = path.join(tuviServerRoot, "node_modules/ts-node");
require(tsNodePath).register({
  transpileOnly: true,
  project: path.join(tuviServerRoot, "tsconfig.json"),
});
const {
  computeChartV2,
  parseOptionalInt,
  parseBoTruGio,
  normalizeGioiTinh,
} = require(path.join(tuviServerRoot, "src/utils/baziV2/baziEngineV2"));
const { formatBaziResultV2, formatBaziBatchV2 } = require(path.join(
  tuviServerRoot,
  "src/utils/baziV2/baziFormatterV2"
));

// Simple authentication middleware for API endpoints
const requireAuthAPI = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const isLoggedIn = req.headers["x-logged-in"];

  // For API calls, we'll check if the request comes from an authenticated page
  // This is a simple check - in production, use proper JWT or session tokens
  if (isLoggedIn === "true") {
    next();
  } else {
    res.status(401).json({ error: "Unauthorized - Please login first" });
  }
};

app.get("/api", requireAuthAPI, (req, res) => {
  try {
    const now = moment();
    const hoTen = req.query.hoten || "";
    let gioSinh = parseInt(req.query.giosinh) || 1;
    let ngaySinh = parseInt(req.query.ngaysinh) || now.date();
    let thangSinh = parseInt(req.query.thangsinh) || now.month() + 1;
    let namSinh = parseInt(req.query.namsinh) || now.year();
    const duongLich = req.query.amlich === "on" ? false : true;

    if (gioSinh === 13) {
      gioSinh = 1;
      [ngaySinh, thangSinh, namSinh] = getNextDay(
        ngaySinh,
        thangSinh,
        namSinh,
        duongLich
      );
    }
    const gioiTinh = req.query.gioitinh === "nam" ? 1 : -1;
    const timeZone = parseInt(req.query.muigio) || 7;
    const luunien = req.query.luunien === "on" ? true : false;
    const namXemTieuVan = parseInt(req.query.namxemtieuvan) || now.year();
    const thangLuuNguyet = parseInt(req.query.thangluunguyet) || null;
    const ngayLuuNhat = parseInt(req.query.ngayluunhat) || null;
    const daivan = req.query.daivan === "on" ? true : false;
    const namXemDaiVan = parseInt(req.query.namxemdaivan) || now.year();
    // Gọi các hàm xử lý
    const data = lapDiaBan(
      diaBan,
      ngaySinh,
      thangSinh,
      namSinh,
      gioSinh,
      gioiTinh,
      duongLich,
      timeZone,
      luunien ? namXemTieuVan : 0,
      daivan ? namXemDaiVan : 0,
      thangLuuNguyet,
      ngayLuuNhat
    );
    const thienBan = new LapThienBan(
      ngaySinh,
      thangSinh,
      namSinh,
      gioSinh,
      gioiTinh,
      hoTen,
      data,
      duongLich,
      7,
      luunien ? namXemTieuVan : 0
    );
    let luuNguyet = [];
    let luuNhat = [];

    const laso = {
      thienBan: thienBan,
      thapNhiCung: data.thapNhiCung,
      maCanChiDaiVan: data.maCanChiDaivan,
      maCanChiTieuVan: data.maCanChiTieuVan,
      maCanChiNguyetVan: data.maCanChiNguyetVan,
      maCanChiNhatVan: data.maCanChiNhatVan,
    };

    res.json(laso);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

app.get("/api/get-bazi", requireAuthAPI, (req, res) => {
  try {
    const now = moment();
    const hoTen = req.query.hoten || "";
    let ngaySinh = parseInt(req.query.ngaysinh) || now.date();
    let thangSinh = parseInt(req.query.thangsinh) || now.month() + 1;
    let namSinh = parseInt(req.query.namsinh) || now.year();
    let gioSinh = parseInt(req.query.giosinh) || 1;
    const duongLich = req.query.amlich === "on" ? false : true;
    const gioiTinh = req.query.gioitinh === "nam" ? 1 : -1;
    const timeZone = parseInt(req.query.muigio) || 7;
    const luunien = req.query.luunien === "on" ? true : false;
    const namXemTieuVan =
      req.query.namxemtieuvan && luunien
        ? parseInt(req.query.namxemtieuvan)
        : undefined;
    const thangLuuNguyet =
      req.query.thangluunguyet && luunien
        ? parseInt(req.query.thangluunguyet)
        : undefined;
    const ngayLuuNhat =
      req.query.ngayluunhat && luunien
        ? parseInt(req.query.ngayluunhat)
        : undefined;
    const gioThoiVan =
      req.query.giothoivan && luunien
        ? parseInt(req.query.giothoivan)
        : undefined;
    const boTruGio = req.query.boTruGio === "on" ? true : false;
    const onlyDecade = req.query.onlyDecade === "on" ? true : false;

    const data = lapDiaBan(
      diaBan,
      ngaySinh,
      thangSinh,
      namSinh,
      gioSinh,
      gioiTinh,
      duongLich,
      timeZone,
      namXemTieuVan,
      0,
      thangLuuNguyet,
      ngayLuuNhat
    );
    let baseInfo = {
      hoTen,
      ngaySinh,
      thangSinh,
      namSinh,
      gioSinh,
      gioiTinh,
      duongLich,
      timeZone,
      namXemTieuVan,
      thangLuuNguyet,
      ngayLuuNhat,
      gioThoiVan,
    };
    let baziResult = getBaziData(
      baseInfo,
      data.thapNhiCung,
      boTruGio,
      onlyDecade
    );
    res.json(baziResult);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

app.get("/api/get-bazi-result-v2", requireAuthAPI, (req, res) => {
  try {
    const ngaySinh = parseOptionalInt(req.query.ngaysinh);
    const thangSinh = parseOptionalInt(req.query.thangsinh);
    const namSinh = parseOptionalInt(req.query.namsinh);
    if (
      ngaySinh === undefined ||
      thangSinh === undefined ||
      namSinh === undefined
    ) {
      return res
        .status(400)
        .json({ error: "ngaysinh, thangsinh, namsinh are required" });
    }

    const gioSinh = parseOptionalInt(req.query.giosinh);
    const phutSinh = parseOptionalInt(req.query.phutsinh);
    const boTruGio = parseBoTruGio(
      req.query.botrugio ?? req.query.boTruGio,
      gioSinh
    );
    const gioiTinhRaw = req.query.gioitinh;
    const gioiTinh =
      gioiTinhRaw === undefined || gioiTinhRaw === ""
        ? 1
        : normalizeGioiTinh(gioiTinhRaw);

    const chart = computeChartV2({
      hoTen: String(req.query.hoten ?? ""),
      ngaySinh,
      thangSinh,
      namSinh,
      gioSinh,
      phutSinh,
      gioiTinh,
      duongLich: req.query.amlich === "on" ? false : true,
      boTruGio,
      timeZone: parseOptionalInt(req.query.muigio) ?? 7,
      namXemDaiVan: parseOptionalInt(req.query.namxemdaivan),
      namXemTieuVan: parseOptionalInt(req.query.namxemtieuvan),
      thangLuuNguyet: parseOptionalInt(req.query.thangluunguyet),
      ngayLuuNhat: parseOptionalInt(req.query.ngayluunhat),
      gioThoiVan: parseOptionalInt(req.query.giothoivan),
      onlyDecade: req.query.onlyDecade === "on",
    });

    res.json({ baziResult: formatBaziResultV2(chart) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// Batch BaZi V2: ONE call for K timeline slices across one or more profiles.
// Mirrors tuvi-server/src/routes/horoscope.routes.ts (POST /api/get-bazi-batch-v2).
app.post("/api/get-bazi-batch-v2", requireAuthAPI, (req, res) => {
  try {
    const body = req.body;
    if (!body || !Array.isArray(body.profiles) || body.profiles.length === 0) {
      return res.status(400).json({ error: "profiles array is required" });
    }
    res.json({ baziResult: formatBaziBatchV2(body) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// Login page - always show login first
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "login.html"));
});

// Test page - accessible after login button click
app.get("/test", (req, res) => {
  res.sendFile(path.join(__dirname, "test.html"));
});

// Serve the main HTML file
app.get("/horoscope", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Start the server
app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
