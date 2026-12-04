
BEGIN;

-- 1. Add tenant_id to order_items and populate it from its parent order.
ALTER TABLE order_items
ADD COLUMN tenant_id BIGINT;

UPDATE order_items oi
SET tenant_id = o.tenant_id
FROM orders o
WHERE oi.order_id = o.id;

ALTER TABLE order_items
ALTER COLUMN tenant_id SET NOT NULL;

-- 2. Make every order accountable to a creator.
ALTER TABLE orders
ALTER COLUMN created_by SET NOT NULL;

-- 3. Add composite unique keys for tenant-scoped references.
ALTER TABLE orders
ADD CONSTRAINT orders_tenant_id_id_key UNIQUE (tenant_id, id);

ALTER TABLE customers
ADD CONSTRAINT customers_tenant_id_id_key UNIQUE (tenant_id, id);

ALTER TABLE warehouses
ADD CONSTRAINT warehouses_tenant_id_id_key UNIQUE (tenant_id, id);

ALTER TABLE products
ADD CONSTRAINT products_tenant_id_id_key UNIQUE (tenant_id, id);

ALTER TABLE users
ADD CONSTRAINT users_tenant_id_id_key UNIQUE (tenant_id, id);

-- 4. Replace order references with tenant-aware foreign keys.
ALTER TABLE orders
DROP CONSTRAINT orders_customer_id_fkey,
DROP CONSTRAINT orders_warehouse_id_fkey,
DROP CONSTRAINT orders_created_by_fkey;

ALTER TABLE orders
ADD CONSTRAINT orders_customer_tenant_fkey
FOREIGN KEY (tenant_id, customer_id)
REFERENCES customers (tenant_id, id),

ADD CONSTRAINT orders_warehouse_tenant_fkey
FOREIGN KEY (tenant_id, warehouse_id)
REFERENCES warehouses (tenant_id, id),

ADD CONSTRAINT orders_creator_tenant_fkey
FOREIGN KEY (tenant_id, created_by)
REFERENCES users (tenant_id, id);

-- 5. Replace order item references with tenant-aware foreign keys.
ALTER TABLE order_items
DROP CONSTRAINT order_items_order_id_fkey,
DROP CONSTRAINT order_items_product_id_fkey;

ALTER TABLE order_items
ADD CONSTRAINT order_items_order_tenant_fkey
FOREIGN KEY (tenant_id, order_id)
REFERENCES orders (tenant_id, id)
ON DELETE CASCADE,

ADD CONSTRAINT order_items_product_tenant_fkey
FOREIGN KEY (tenant_id, product_id)
REFERENCES products (tenant_id, id);

-- 6. Prevent duplicate product lines in one order.
ALTER TABLE order_items
ADD CONSTRAINT order_items_order_product_unique
UNIQUE (order_id, product_id);

COMMIT;
