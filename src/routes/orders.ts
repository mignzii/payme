import { Router, Request, Response } from "express";
import { z } from "zod";
import { createOrder, getOrderById } from "../services/orderService";

const router = Router();

const CreateOrderSchema = z.object({
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
});

router.post("/", (req: Request, res: Response) => {
  const result = CreateOrderSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: result.error.flatten() });
    return;
  }

  try {
    const order = createOrder(result.data.items);
    res.status(201).json(order);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    if (e.status && e.message) {
      res.status(e.status).json({ error: e.message });
      return;
    }
    throw err;
  }
});

router.get("/:id", (req: Request, res: Response) => {
  const order = getOrderById(req.params.id);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  res.json(order);
});

export default router;
