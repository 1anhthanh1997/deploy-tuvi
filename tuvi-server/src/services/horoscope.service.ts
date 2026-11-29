import { Request } from "express";
import moment from "moment";
import {
  BatchBaziRequestBody,
  parseBoTruGio,
  parseOptionalInt,
  normalizeGioiTinh,
  computeChartV2,
  BaziV2QueryInput,
} from "../utils/baziV2/baziEngineV2";
import {
  formatBaziBatchV2,
  formatBaziResultV2,
} from "../utils/baziV2/baziFormatterV2";

const { lapDiaBan } = require("../utils/helper/lapDiaBan");
const LapThienBan = require("../utils/helper/thienBan");
const diaBan = require("../utils/helper/diaBan");
const {
  getMainInfoText,
  getTimelineInfoText,
  getStartDecade,
  getBaziText,
} = require("../utils/helper/getMainInfo");

const { getNextDay, getGioSinhIndex } = require("../utils/helper/amDuong");

const calculateHoroscope = (req: Request) => {
  const now = moment();
  const hoTen = req.query.hoten || "";
  let ngaySinh = parseInt(req.query.ngaysinh as string) || now.date();
  let thangSinh = parseInt(req.query.thangsinh as string) || now.month() + 1;
  let namSinh = parseInt(req.query.namsinh as string) || now.year();
  let gioSinh = parseInt(req.query.giosinh as string) || 1;
  const duongLich = req.query.amlich === "on" ? false : true;
  const gioiTinh = req.query.gioitinh === "nam" ? 1 : -1;
  const timeZone = parseInt(req.query.muigio as string) || 7;
  const namXemTieuVan = parseInt(req.query.namxemtieuvan as string) || 0;
  const namXemDaiVan =
    parseInt(req.query.namxemdaivan as string) || namXemTieuVan;
  const thangLuuNguyet = parseInt(req.query.thangluunhat as string) || 0;
  const ngayLuuNhat = parseInt(req.query.ngayluunhat as string) || 0;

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
    namXemDaiVan,
    thangLuuNguyet,
    ngayLuuNhat,
  };

  // Gọi các hàm xử lý

  return {
    mainLaSoText: getMainInfoText(baseInfo),
    timeLineLaSoText: getTimelineInfoText(baseInfo),
  };
};

const getStartDecadeYear = (req: Request) => {
  const now = moment();
  const hoTen = req.query.hoten || "";
  let ngaySinh = parseInt(req.query.ngaysinh as string) || now.date();
  let thangSinh = parseInt(req.query.thangsinh as string) || now.month() + 1;
  let namSinh = parseInt(req.query.namsinh as string) || now.year();
  let gioSinh = parseInt(req.query.giosinh as string) || 1;
  const duongLich = req.query.amlich === "on" ? false : true;
  const gioiTinh = req.query.gioitinh === "nam" ? 1 : -1;
  const timeZone = parseInt(req.query.muigio as string) || 7;
  const namXemTieuVan = parseInt(req.query.namxemtieuvan as string) || 0;
  const namXemDaiVan =
    parseInt(req.query.namxemdaivan as string) || namXemTieuVan;
  const thangLuuNguyet = parseInt(req.query.thangluunhat as string) || 0;
  const ngayLuuNhat = parseInt(req.query.ngayluunhat as string) || 0;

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
    namXemDaiVan,
    thangLuuNguyet,
    ngayLuuNhat,
  };

  return { startDecadeYear: getStartDecade(baseInfo) };
};

const getBaziResult = (req: Request) => {
  const now = moment();
  const hoTen = req.query.hoten || "";
  let ngaySinh = parseInt(req.query.ngaysinh as string) || now.date();
  let thangSinh = parseInt(req.query.thangsinh as string) || now.month() + 1;
  let namSinh = parseInt(req.query.namsinh as string) || now.year();
  let gioSinh = req.query.giosinh
    ? parseInt(req.query.giosinh as string)
    : undefined;
  const duongLich = req.query.amlich === "on" ? false : true;
  const gioiTinh = req.query.gioitinh === "nam" ? 1 : -1;
  const timeZone = parseInt(req.query.muigio as string) || 7;
  const namXemTieuVan = req.query.namxemtieuvan
    ? parseInt(req.query.namxemtieuvan as string)
    : undefined;
  const namXemDaiVan =
    parseInt(req.query.namxemdaivan as string) || namXemTieuVan;
  const thangLuuNguyet = req.query.thangluunguyet
    ? parseInt(req.query.thangluunguyet as string)
    : undefined;
  const ngayLuuNhat = req.query.ngayluunhat
    ? parseInt(req.query.ngayluunhat as string)
    : undefined;
  const gioThoiVan = req.query.giothoivan
    ? parseInt(req.query.giothoivan as string)
    : undefined;

  const noneHour = gioSinh === undefined;

  let baseInfo = {
    hoTen,
    ngaySinh,
    thangSinh,
    namSinh,
    gioSinh,
    gioiTinh,
    duongLich,
    timeZone,
    namXemDaiVan,
    namXemTieuVan,
    thangLuuNguyet,
    ngayLuuNhat,
    gioThoiVan,
  };

  return {
    baziResult: getBaziText(baseInfo, noneHour),
  };
};

const buildV2QueryFromRequest = (req: Request): BaziV2QueryInput => {
  const hoTen = String(req.query.hoten ?? "");
  const ngaySinh = parseOptionalInt(req.query.ngaysinh);
  const thangSinh = parseOptionalInt(req.query.thangsinh);
  const namSinh = parseOptionalInt(req.query.namsinh);
  if (ngaySinh === undefined || thangSinh === undefined || namSinh === undefined) {
    throw new Error("ngaysinh, thangsinh, namsinh are required");
  }
  const gioSinh = parseOptionalInt(req.query.giosinh);
  const phutSinh = parseOptionalInt(req.query.phutsinh);
  const boTruGio = parseBoTruGio(req.query.botrugio ?? req.query.boTruGio, gioSinh);
  const gioiTinhRaw = req.query.gioitinh;
  const gioiTinh =
    gioiTinhRaw === undefined || gioiTinhRaw === ""
      ? 1
      : normalizeGioiTinh(gioiTinhRaw);
  const duongLich = req.query.amlich === "on" ? false : true;
  const timeZone = parseOptionalInt(req.query.muigio) ?? 7;

  return {
    hoTen,
    ngaySinh,
    thangSinh,
    namSinh,
    gioSinh,
    phutSinh,
    gioiTinh,
    duongLich,
    boTruGio,
    timeZone,
    namXemDaiVan: parseOptionalInt(req.query.namxemdaivan),
    namXemTieuVan: parseOptionalInt(req.query.namxemtieuvan),
    thangLuuNguyet: parseOptionalInt(req.query.thangluunguyet),
    ngayLuuNhat: parseOptionalInt(req.query.ngayluunhat),
    gioThoiVan: parseOptionalInt(req.query.giothoivan),
  };
};

const getBaziResultV2 = (req: Request) => {
  const input = buildV2QueryFromRequest(req);
  const chart = computeChartV2(input);
  return { baziResult: formatBaziResultV2(chart) };
};

const getBaziBatchV2 = (req: Request) => {
  const body = req.body as BatchBaziRequestBody;
  return { baziResult: formatBaziBatchV2(body) };
};

export default {
  calculateHoroscope,
  getStartDecadeYear,
  getBaziResult,
  getBaziResultV2,
  getBaziBatchV2,
};
