import { Router, Request, Response } from "express";
import { z } from "zod";
import {
  createProduct,
  listProducts,
  getProductById,
} from "../services/productService";

const router = Router();

const CreateProductSchema = z.object({
  name: z.string().min(1),
  price: z.number().int().positive(),
  stock: z.number().int().nonnegative().optional(),
});

router.post("/", (req: Request, res: Response) => {
  const result = CreateProductSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: result.error.flatten() });
    return;
  }
  const product = createProduct(result.data);
  res.status(201).json(product);
});

router.get("/", (_req: Request, res: Response) => {
  res.json(listProducts());
});

router.get("/:id", (req: Request, res: Response) => {
  const product = getProductById(req.params.id);
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }
  res.json(product);
});

export default router;
