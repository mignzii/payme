import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app";

let productId: string;
let productWithStockId: string;

beforeEach(async () => {
  const p1 = await request(app)
    .post("/products")
    .send({ name: "Boubou", price: 8000 });
  productId = p1.body.id;

  const p2 = await request(app)
    .post("/products")
    .send({ name: "Chaussures", price: 12000, stock: 3 });
  productWithStockId = p2.body.id;
});

describe("Orders", () => {
  it("creates an order with multiple items and computes the total", async () => {
    const res = await request(app)
      .post("/orders")
      .send({
        items: [
          { product_id: productId, quantity: 2 },
          { product_id: productWithStockId, quantity: 1 },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.total).toBe(8000 * 2 + 12000 * 1);
    expect(res.body.status).toBe("pending");
    expect(res.body.items).toHaveLength(2);
  });

  it("decrements stock when order is created", async () => {
    await request(app)
      .post("/orders")
      .send({ items: [{ product_id: productWithStockId, quantity: 2 }] });

    const product = await request(app).get(`/products/${productWithStockId}`);
    expect(product.body.stock).toBe(1);
  });

  it("returns 422 when stock is insufficient", async () => {
    const res = await request(app)
      .post("/orders")
      .send({ items: [{ product_id: productWithStockId, quantity: 10 }] });

    expect(res.status).toBe(422);
  });

  it("returns 404 when product does not exist", async () => {
    const res = await request(app)
      .post("/orders")
      .send({
        items: [
          {
            product_id: "00000000-0000-0000-0000-000000000000",
            quantity: 1,
          },
        ],
      });

    expect(res.status).toBe(404);
  });

  it("rejects an order with an empty items array", async () => {
    const res = await request(app).post("/orders").send({ items: [] });
    expect(res.status).toBe(400);
  });

  it("does not decrement stock if the transaction fails midway", async () => {
    const res = await request(app)
      .post("/orders")
      .send({
        items: [
          { product_id: productWithStockId, quantity: 1 },
          { product_id: "00000000-0000-0000-0000-000000000000", quantity: 1 },
        ],
      });

    expect(res.status).toBe(404);

    const product = await request(app).get(`/products/${productWithStockId}`);
    expect(product.body.stock).toBe(3);
  });

  it("retrieves an order by id", async () => {
    const created = await request(app)
      .post("/orders")
      .send({ items: [{ product_id: productId, quantity: 1 }] });

    const res = await request(app).get(`/orders/${created.body.id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.body.id);
    expect(res.body.items[0].product_name).toBe("Boubou");
  });

  it("returns 404 for unknown order id", async () => {
    const res = await request(app).get(
      "/orders/00000000-0000-0000-0000-000000000000"
    );
    expect(res.status).toBe(404);
  });
});
