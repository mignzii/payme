import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app";

describe("Products", () => {
  it("creates a product without stock", async () => {
    const res = await request(app).post("/products").send({
      name: "T-shirt",
      price: 5000,
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: "T-shirt",
      price: 5000,
      stock: null,
    });
    expect(res.body.id).toBeDefined();
  });

  it("creates a product with stock", async () => {
    const res = await request(app).post("/products").send({
      name: "Casquette",
      price: 3000,
      stock: 10,
    });

    expect(res.status).toBe(201);
    expect(res.body.stock).toBe(10);
  });

  it("rejects a product with missing name", async () => {
    const res = await request(app).post("/products").send({ price: 1000 });
    expect(res.status).toBe(400);
  });

  it("rejects a product with non-integer price", async () => {
    const res = await request(app)
      .post("/products")
      .send({ name: "X", price: 10.5 });
    expect(res.status).toBe(400);
  });

  it("rejects a product with negative price", async () => {
    const res = await request(app)
      .post("/products")
      .send({ name: "X", price: -100 });
    expect(res.status).toBe(400);
  });

  it("lists all products", async () => {
    await request(app).post("/products").send({ name: "A", price: 1000 });
    await request(app).post("/products").send({ name: "B", price: 2000 });

    const res = await request(app).get("/products");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  it("returns a product by id", async () => {
    const created = await request(app)
      .post("/products")
      .send({ name: "Chaussures", price: 15000 });

    const res = await request(app).get(`/products/${created.body.id}`);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Chaussures");
  });

  it("returns 404 for unknown product id", async () => {
    const res = await request(app).get(
      "/products/00000000-0000-0000-0000-000000000000"
    );
    expect(res.status).toBe(404);
  });
});
