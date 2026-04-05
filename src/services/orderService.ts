import { v4 as uuidv4 } from "uuid";
import db from "../db/database";
import { Order, OrderItem, OrderWithItems } from "../types";
import logger from "../logger";

interface OrderItemInput {
  product_id: string;
  quantity: number;
}

export function createOrder(items: OrderItemInput[]): OrderWithItems {
  const orderId = uuidv4();
  const now = Date.now();

  const createOrderTx = db.transaction((itemInputs: OrderItemInput[]) => {
    type ResolvedProduct = {
      id: string;
      name: string;
      price: number;
      stock: number | null;
      quantity: number;
    };

    let total = 0;
    const resolvedProducts: ResolvedProduct[] = [];

    for (const input of itemInputs) {
      const product = db
        .prepare("SELECT * FROM products WHERE id = ?")
        .get(input.product_id) as
        | { id: string; name: string; price: number; stock: number | null }
        | undefined;

      if (!product) {
        throw { status: 404, message: `Product ${input.product_id} not found` };
      }

      if (product.stock !== null && product.stock < input.quantity) {
        throw {
          status: 422,
          message: `Insufficient stock for product "${product.name}". Available: ${product.stock}`,
        };
      }

      total += product.price * input.quantity;
      resolvedProducts.push({ ...product, quantity: input.quantity });
    }

    db.prepare(
      "INSERT INTO orders (id, status, total, created_at) VALUES (?, 'pending', ?, ?)"
    ).run(orderId, total, now);

    const resolvedItems: (OrderItem & { product_name: string })[] = [];

    for (const product of resolvedProducts) {
      if (product.stock !== null) {
        db.prepare("UPDATE products SET stock = stock - ? WHERE id = ?").run(
          product.quantity,
          product.id
        );
      }

      const itemId = uuidv4();

      db.prepare(
        "INSERT INTO order_items (id, order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?, ?)"
      ).run(itemId, orderId, product.id, product.quantity, product.price);

      resolvedItems.push({
        id: itemId,
        order_id: orderId,
        product_id: product.id,
        quantity: product.quantity,
        unit_price: product.price,
        product_name: product.name,
      });
    }

    return { total, items: resolvedItems };
  });

  const { total, items: resolvedItems } = createOrderTx(items);

  logger.info("Order created", {
    orderId,
    total,
    itemCount: resolvedItems.length,
  });

  return {
    id: orderId,
    status: "pending",
    total,
    created_at: now,
    items: resolvedItems,
  };
}

export function getOrderById(id: string): OrderWithItems | null {
  const order = db
    .prepare("SELECT * FROM orders WHERE id = ?")
    .get(id) as Order | undefined;

  if (!order) return null;

  const items = db
    .prepare(
      `SELECT oi.*, p.name as product_name
       FROM order_items oi
       JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ?`
    )
    .all(id) as (OrderItem & { product_name: string })[];

  return { ...order, items };
}
