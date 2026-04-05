import { v4 as uuidv4 } from "uuid";
import db from "../db/database";
import { Payment, Checkout, Order } from "../types";
import logger from "../logger";

const MAX_RETRIES = 3;
const BASE_RETRY_DELAY_MS = 5000;
const SUCCESS_RATE = 0.8;

export function initiatePayment(
  token: string,
  idempotencyKey?: string
): Payment {
  const checkout = db
    .prepare("SELECT * FROM checkouts WHERE token = ?")
    .get(token) as Checkout | undefined;

  if (!checkout) {
    throw { status: 404, message: "Checkout not found" };
  }

  if (checkout.expires_at !== null && checkout.expires_at < Date.now()) {
    throw { status: 410, message: "Checkout link has expired" };
  }

  if (idempotencyKey) {
    const existing = db
      .prepare("SELECT * FROM payments WHERE idempotency_key = ?")
      .get(idempotencyKey) as Payment | undefined;

    if (existing) {
      return existing;
    }
  }

  const activePayment = db
    .prepare(
      "SELECT * FROM payments WHERE order_id = ? AND status IN ('pending', 'paid')"
    )
    .get(checkout.order_id) as Payment | undefined;

  if (activePayment) {
    if (activePayment.status === "paid") {
      throw { status: 409, message: "Order has already been paid" };
    }
    throw { status: 409, message: "A payment is already being processed" };
  }

  const now = Date.now();
  const payment: Payment = {
    id: uuidv4(),
    order_id: checkout.order_id,
    checkout_id: checkout.id,
    status: "pending",
    idempotency_key: idempotencyKey ?? null,
    retry_count: 0,
    created_at: now,
    updated_at: now,
  };

  db.prepare(
    `INSERT INTO payments (id, order_id, checkout_id, status, idempotency_key, retry_count, created_at, updated_at)
     VALUES (?, ?, ?, 'pending', ?, 0, ?, ?)`
  ).run(
    payment.id,
    payment.order_id,
    payment.checkout_id,
    payment.idempotency_key,
    now,
    now
  );

  const delay = 3000 + Math.random() * 2000;
  setTimeout(() => processPayment(payment.id), delay);

  logger.info(`Payment initiated`, { paymentId: payment.id, orderId: payment.order_id });

  return payment;
}

function processPayment(paymentId: string): void {
  const payment = db
    .prepare("SELECT * FROM payments WHERE id = ?")
    .get(paymentId) as Payment | undefined;

  if (!payment || payment.status !== "pending") return;

  const success = Math.random() < SUCCESS_RATE;

  if (success) {
    const now = Date.now();
    db.transaction(() => {
      db.prepare(
        "UPDATE payments SET status = 'paid', updated_at = ? WHERE id = ?"
      ).run(now, paymentId);
      db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(
        payment.order_id
      );
    })();

    logger.info("Payment succeeded", { paymentId, orderId: payment.order_id });
  } else {
    scheduleRetryOrFail(payment);
  }
}

function scheduleRetryOrFail(payment: Payment): void {
  if (payment.retry_count < MAX_RETRIES) {
    const nextRetry = payment.retry_count + 1;
    const delay = BASE_RETRY_DELAY_MS * Math.pow(2, payment.retry_count);

    db.prepare(
      "UPDATE payments SET retry_count = ?, updated_at = ? WHERE id = ?"
    ).run(nextRetry, Date.now(), payment.id);

    logger.warn("Payment failed, scheduling retry", {
      paymentId: payment.id,
      retryCount: nextRetry,
      delayMs: delay,
    });

    setTimeout(() => processPayment(payment.id), delay);
  } else {
    const now = Date.now();
    db.transaction(() => {
      db.prepare(
        "UPDATE payments SET status = 'failed', updated_at = ? WHERE id = ?"
      ).run(now, payment.id);
      db.prepare("UPDATE orders SET status = 'failed' WHERE id = ?").run(
        payment.order_id
      );

      const order = db
        .prepare("SELECT * FROM orders WHERE id = ?")
        .get(payment.order_id) as Order | undefined;

      if (order) {
        restoreStock(payment.order_id);
      }
    })();

    logger.error("Payment permanently failed after max retries", {
      paymentId: payment.id,
      orderId: payment.order_id,
    });
  }
}

function restoreStock(orderId: string): void {
  const items = db
    .prepare("SELECT * FROM order_items WHERE order_id = ?")
    .all(orderId) as { product_id: string; quantity: number }[];

  for (const item of items) {
    db.prepare(
      "UPDATE products SET stock = stock + ? WHERE id = ? AND stock IS NOT NULL"
    ).run(item.quantity, item.product_id);
  }
}

export function getPaymentById(id: string): Payment | null {
  return (
    (db.prepare("SELECT * FROM payments WHERE id = ?").get(id) as Payment) ??
    null
  );
}
