import { v4 as uuidv4 } from "uuid";
import db from "../db/database";
import { Checkout, Order } from "../types";
import logger from "../logger";

const CHECKOUT_TTL_MS =
  Number(process.env.CHECKOUT_TTL_MINUTES || 30) * 60 * 1000;

export function createCheckout(orderId: string): Checkout & {
  checkout_url: string;
} {
  const order = db
    .prepare("SELECT * FROM orders WHERE id = ?")
    .get(orderId) as Order | undefined;

  if (!order) {
    throw { status: 404, message: "Order not found" };
  }

  if (order.status !== "pending") {
    throw {
      status: 409,
      message: `Order is already ${order.status}`,
    };
  }

  const existing = db
    .prepare("SELECT * FROM checkouts WHERE order_id = ?")
    .get(orderId) as Checkout | undefined;

  if (existing) {
    const isExpired =
      existing.expires_at !== null && existing.expires_at < Date.now();

    if (!isExpired) {
      return {
        ...existing,
        checkout_url: buildUrl(existing.token),
      };
    }

    logger.warn("Checkout link expired, generating a new one", {
      orderId,
      expiredCheckoutId: existing.id,
    });
    db.prepare("DELETE FROM checkouts WHERE id = ?").run(existing.id);
  }

  const checkout: Checkout = {
    id: uuidv4(),
    order_id: orderId,
    token: uuidv4(),
    expires_at: Date.now() + CHECKOUT_TTL_MS,
    created_at: Date.now(),
  };

  db.prepare(
    "INSERT INTO checkouts (id, order_id, token, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(
    checkout.id,
    checkout.order_id,
    checkout.token,
    checkout.expires_at,
    checkout.created_at
  );

  logger.info("Checkout created", {
    checkoutId: checkout.id,
    orderId,
    expiresAt: checkout.expires_at,
  });

  return { ...checkout, checkout_url: buildUrl(checkout.token) };
}

export function getCheckoutByToken(token: string): Checkout | null {
  return (
    (db
      .prepare("SELECT * FROM checkouts WHERE token = ?")
      .get(token) as Checkout) ?? null
  );
}

function buildUrl(token: string): string {
  const base = process.env.BASE_URL || "http://localhost:3000";
  return `${base}/checkout/${token}`;
}
