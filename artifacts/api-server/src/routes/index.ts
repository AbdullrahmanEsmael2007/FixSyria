import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import storageRouter from "./storage";
import reportsRouter from "./reports";
import mapsRouter from "./maps";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(storageRouter);
router.use(reportsRouter);
router.use(mapsRouter);

export default router;
