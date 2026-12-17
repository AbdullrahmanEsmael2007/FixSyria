import { Router, type IRouter } from "express";
import { db, earlyAccessTable } from "@workspace/db";
import { SignupEarlyAccessBody, SignupEarlyAccessResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/early-access", async (req, res) => {
  const parsed = SignupEarlyAccessBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  await db.insert(earlyAccessTable).values({ email }).onConflictDoNothing();
  res.status(200).json(SignupEarlyAccessResponse.parse({ ok: true }));
});

export default router;
