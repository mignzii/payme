export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number | null;
}

export interface Order {
  id: string;
  status: "pending" | "paid" | "failed";
  total: number;
  created_at: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
}

export interface OrderWithItems extends Order {
  items: (OrderItem & { product_name: string })[];
}

export interface Checkout {
  id: string;
  order_id: string;
  token: string;
  expires_at: number | null;
  created_at: number;
}

export interface Payment {
  id: string;
  order_id: string;
  checkout_id: string;
  status: "pending" | "paid" | "failed";
  idempotency_key: string | null;
  retry_count: number;
  created_at: number;
  updated_at: number;
}
