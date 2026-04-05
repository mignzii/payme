import express from "express";
import morgan from "morgan";
import productRoutes from "./routes/products";
import orderRoutes from "./routes/orders";
import checkoutRoutes from "./routes/checkout";
import paymentRoutes from "./routes/payments";

const app = express();

app.use(express.json());
app.use(morgan("dev"));

app.use("/products", productRoutes);
app.use("/orders", orderRoutes);
app.use("/", checkoutRoutes);
app.use("/", paymentRoutes);

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    res.status(500).json({ error: "Internal server error" });
  }
);

export default app;
