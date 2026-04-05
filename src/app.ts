import express from "express";
import morgan from "morgan";
import productRoutes from "./routes/products";
import orderRoutes from "./routes/orders";
import checkoutRoutes from "./routes/checkout";
import paymentRoutes from "./routes/payments";
import logger from "./logger";

const app = express();

app.use(express.json());
app.use(
  morgan("combined", {
    stream: { write: (message) => logger.http(message.trim()) },
  })
);

app.use("/products", productRoutes);
app.use("/orders", orderRoutes);
app.use("/", checkoutRoutes);
app.use("/", paymentRoutes);

app.use(
  (
    err: Error,
    req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    logger.error("Unhandled error", {
      message: err.message,
      stack: err.stack,
      method: req.method,
      url: req.url,
    });
    res.status(500).json({ error: "Internal server error" });
  }
);

export default app;
