import { v4 as uuidv4 } from "uuid";
import db from "../db/database";
import { Product } from "../types";

export function createProduct(data: {
  name: string;
  price: number;
  stock?: number;
}): Product {
  const product: Product = {
    id: uuidv4(),
    name: data.name,
    price: data.price,
    stock: data.stock ?? null,
  };

  db.prepare(
    "INSERT INTO products (id, name, price, stock) VALUES (?, ?, ?, ?)"
  ).run(product.id, product.name, product.price, product.stock);

  return product;
}

export function listProducts(): Product[] {
  return db.prepare("SELECT * FROM products").all() as Product[];
}

export function getProductById(id: string): Product | null {
  return (
    (db.prepare("SELECT * FROM products WHERE id = ?").get(id) as Product) ??
    null
  );
}
