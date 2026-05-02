import { Router, type IRouter } from "express";
import healthRouter from "./health";
import insightsRouter from "./insights";
import connectorRouter from "./connector";

const router: IRouter = Router();

router.use(healthRouter);
router.use(insightsRouter);
router.use(connectorRouter);

export default router;
