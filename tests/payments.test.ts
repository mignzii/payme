import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app";
import db from "../src/db/database";

let orderId: string;
let checkoutToken: string;

beforeEach(async () => {
  const product = await request(app)
    .post("/products")
    .send({ name: "Produit test", price: 5000, stock: 10 });

  const order = await request(app)
    .post("/orders")
    .send({ items: [{ product_id: product.body.id, quantity: 1 }] });

  orderId = order.body.id;

  const checkout = await request(app).post(`/orders/${orderId}/checkout`);
  checkoutToken = checkout.body.token;
});

describe("Checkout", () => {
  it("generates a checkout link for a pending order", async () => {
    const res = await request(app).get(`/checkout/${checkoutToken}`);
    expect(res.status).toBe(200);
    expect(res.body.checkout).toBeDefined();
    expect(res.body.order.id).toBe(orderId);
  });

  it("returns the same checkout link on duplicate request", async () => {
    const first = await request(app).post(`/orders/${orderId}/checkout`);
    const second = await request(app).post(`/orders/${orderId}/checkout`);

    expect(first.body.token).toBe(second.body.token);
  });

  it("returns 410 for an expired checkout link", async () => {
    db.prepare("UPDATE checkouts SET expires_at = ? WHERE token = ?").run(
      Date.now() - 1000,
      checkoutToken
    );

    const res = await request(app).get(`/checkout/${checkoutToken}`);
    expect(res.status).toBe(410);
  });

  it("returns 404 for unknown token", async () => {
    const res = await request(app).get("/checkout/unknown-token");
    expect(res.status).toBe(404);
  });
});

describe("Payments", () => {
  it("initiates a payment and returns pending status", async () => {
    const res = await request(app).post(`/checkout/${checkoutToken}/pay`);
    expect(res.status).toBe(202);
    expect(res.body.status).toBe("pending");
    expect(res.body.order_id).toBe(orderId);
  });

  it("returns the same payment for the same idempotency key", async () => {
    const key = "unique-key-123";

    const first = await request(app)
      .post(`/checkout/${checkoutToken}/pay`)
      .set("Idempotency-Key", key);

    const second = await request(app)
      .post(`/checkout/${checkoutToken}/pay`)
      .set("Idempotency-Key", key);

    expect(first.body.id).toBe(second.body.id);
  });

  it("prevents double payment on the same order", async () => {
    await request(app).post(`/checkout/${checkoutToken}/pay`);

    const second = await request(app).post(`/checkout/${checkoutToken}/pay`);
    expect(second.status).toBe(409);
  });

  it("prevents payment on an expired checkout link", async () => {
    db.prepare("UPDATE checkouts SET expires_at = ? WHERE token = ?").run(
      Date.now() - 1000,
      checkoutToken
    );

    const res = await request(app).post(`/checkout/${checkoutToken}/pay`);
    expect(res.status).toBe(410);
  });

  it("returns 404 for payment with unknown checkout token", async () => {
    const res = await request(app).post("/checkout/bad-token/pay");
    expect(res.status).toBe(404);
  });

  it("retrieves a payment by id", async () => {
    const payment = await request(app).post(`/checkout/${checkoutToken}/pay`);
    const paymentId = payment.body.id;

    const res = await request(app).get(`/payments/${paymentId}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(paymentId);
  });

  it("prevents payment on an already paid order", async () => {
    db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(orderId);
    db.prepare(
      `INSERT INTO payments (id, order_id, checkout_id, status, idempotency_key, retry_count, created_at, updated_at)
       SELECT '00000000-0000-0000-0000-000000000001', id, (SELECT id FROM checkouts WHERE order_id = orders.id LIMIT 1), 'paid', NULL, 0, ?, ?
       FROM orders WHERE id = ?`
    ).run(Date.now(), Date.now(), orderId);

    const res = await request(app).post(`/checkout/${checkoutToken}/pay`);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already been paid/i);
  });
});
