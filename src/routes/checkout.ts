import { Router, Request, Response } from "express";
import {
  createCheckout,
  getCheckoutByToken,
} from "../services/checkoutService";
import { getOrderById } from "../services/orderService";

const router = Router();

router.post("/orders/:id/checkout", (req: Request, res: Response) => {
  try {
    const checkout = createCheckout(req.params.id);
    res.status(201).json(checkout);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    if (e.status && e.message) {
      res.status(e.status).json({ error: e.message });
      return;
    }
    throw err;
  }
});

router.get("/checkout/:token", (req: Request, res: Response) => {
  const checkout = getCheckoutByToken(req.params.token);
  if (!checkout) {
    res.status(404).json({ error: "Checkout not found" });
    return;
  }

  if (checkout.expires_at !== null && checkout.expires_at < Date.now()) {
    res.status(410).json({ error: "Checkout link has expired" });
    return;
  }

  const order = getOrderById(checkout.order_id);
  res.json({ checkout, order });
});

export default router;
