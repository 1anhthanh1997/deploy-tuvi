import { Request, Response, NextFunction } from "express";
import horoscopeService from "../services/horoscope.service";

const getHoroscope = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const horoscope = await horoscopeService.calculateHoroscope(req);
    res.status(200).json(horoscope);
  } catch (error) {
    next(error);
  }
};

const getStartDecade = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const startDecade = await horoscopeService.getStartDecadeYear(req);
    res.status(200).json(startDecade);
  } catch (error) {
    next(error);
  }
};

const getBaziResult = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const baziResult = await horoscopeService.getBaziResult(req);
    res.status(200).json(baziResult);
  } catch (error) {
    next(error);
  }
};

const getBaziResultV2 = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const baziResult = await horoscopeService.getBaziResultV2(req);
    res.status(200).json(baziResult);
  } catch (error) {
    next(error);
  }
};

const getBaziBatchV2 = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const baziResult = await horoscopeService.getBaziBatchV2(req);
    res.status(200).json(baziResult);
  } catch (error) {
    next(error);
  }
};

export default {
  getHoroscope,
  getStartDecade,
  getBaziResult,
  getBaziResultV2,
  getBaziBatchV2,
};
