import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import storageRouter from "./storage";
import reportsRouter from "./reports";
import reportMergesRouter from "./report-merges";
import mapsRouter from "./maps";
import earlyAccessRouter from "./early-access";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(storageRouter);
router.use(reportsRouter);
router.use(reportMergesRouter);
router.use(mapsRouter);
router.use(earlyAccessRouter);

export default router;
