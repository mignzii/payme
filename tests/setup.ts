import { beforeEach } from "vitest";
import db from "../src/db/database";

beforeEach(() => {
  db.exec("DELETE FROM payments");
  db.exec("DELETE FROM checkouts");
  db.exec("DELETE FROM order_items");
  db.exec("DELETE FROM orders");
  db.exec("DELETE FROM products");
});
