import { Router, Request, Response } from "express";
import { initiatePayment, getPaymentById } from "../services/paymentService";

const router = Router();

router.post("/checkout/:token/pay", (req: Request, res: Response) => {
  const idempotencyKey = req.headers["idempotency-key"] as string | undefined;

  try {
    const payment = initiatePayment(req.params.token, idempotencyKey);
    const statusCode = payment.status === "pending" ? 202 : 200;
    res.status(statusCode).json(payment);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    if (e.status && e.message) {
      res.status(e.status).json({ error: e.message });
      return;
    }
    throw err;
  }
});

router.get("/payments/:id", (req: Request, res: Response) => {
  const payment = getPaymentById(req.params.id);
  if (!payment) {
    res.status(404).json({ error: "Payment not found" });
    return;
  }
  res.json(payment);
});

export default router;
