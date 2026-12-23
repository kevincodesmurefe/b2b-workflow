
import { PoolClient } from 'pg';
import { pool } from '../db/pool';
import { reserveInventoryOnClient } from './inventory.models';
import { releaseInventoryOnClient } from './inventory.models';
import { AppError } from '../utils/appError';

export interface OrderItem {
    id: number;
    productId: number;
    productName: string;
    sku: string;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
}

export interface Order {
    id: number;
    tenantId: number;
    customerId: number;
    warehouseId: number;
    status: string;
    totalAmount: string;
    createdBy: number;
    createdAt: string;
    updatedAt: string;
}

export interface OrderDetails extends Order {
    items: OrderItem[];
}

const ORDER_COLUMNS = ` id, tenant_id AS "tenantId", customer_id AS "customerId", warehouse_id AS "warehouseId", status, total_amount AS "totalAmount", created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt" `;

const updateOrderTotalOnClient = async ( client: PoolClient, tenantId: number, orderId: number ): Promise<void> => {
    await client.query( `UPDATE orders SET total_amount = ( SELECT COALESCE(SUM(line_total), 0) FROM order_items WHERE tenant_id = $1 AND order_id = $2 ), updated_at = NOW() WHERE tenant_id = $1 AND id = $2`, [tenantId, orderId] );
};

const getPendingOrderOnClient = async ( client: PoolClient, tenantId: number, orderId: number ): Promise<void> => {
    const result = await client.query( `SELECT status FROM orders WHERE tenant_id = $1 AND id = $2 FOR UPDATE`, [tenantId, orderId] );
    if (!result.rowCount) throw new AppError('Order not found', 404);
    if (result.rows[0].status !== 'pending')  throw new AppError('Only pending orders can be modified', 400);
};

export const createOrder = async (tenantId: number, customerId: number, warehouseId: number, userId: number): Promise<Order> => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const customer = await client.query( `SELECT id FROM customers WHERE tenant_id = $1 AND id = $2 AND is_active = true FOR SHARE`, [tenantId, customerId] );
        if (!customer.rowCount) throw new AppError('Customer not found or inactive', 400);
        const warehouse = await client.query( `SELECT id FROM warehouses WHERE tenant_id = $1 AND id = $2 AND is_active = true FOR SHARE`, [tenantId, warehouseId] );
        if (!warehouse.rowCount) throw new AppError('Warehouse not found or inactive', 400);

        const result = await client.query( `INSERT INTO orders (tenant_id, customer_id, warehouse_id, created_by)
            VALUES ($1, $2, $3, $4) RETURNING ${ORDER_COLUMNS}`, [tenantId, customerId, warehouseId, userId] );
        await client.query('COMMIT');
        return result.rows[0];
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

export const getOrder = async ( tenantId: number, orderId: number ): Promise<OrderDetails> => {
    const orderResult = await pool.query( `SELECT ${ORDER_COLUMNS} FROM orders WHERE tenant_id = $1 AND id = $2`, [tenantId, orderId] );
    if (!orderResult.rowCount) throw new AppError('Order not found', 404);
    const itemsResult = await pool.query(
        `SELECT oi.id, oi.product_id AS "productId", p.name AS "productName", p.sku, oi.quantity, oi.unit_price AS "unitPrice", oi.line_total AS "lineTotal" FROM order_items oi
        JOIN products p ON p.id = oi.product_id AND p.tenant_id = oi.tenant_id WHERE oi.tenant_id = $1 AND oi.order_id = $2
        ORDER BY oi.id`, [tenantId, orderId] );
    return { ...orderResult.rows[0], items: itemsResult.rows };
};

export const addOrderItem = async ( tenantId: number, orderId: number, productId: number, quantity: number ): Promise<void> => {
    if (!Number.isInteger(quantity) || quantity <= 0) throw new AppError('Quantity must be a positive integer', 400);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await getPendingOrderOnClient(client, tenantId, orderId);
        const productResult = await client.query( `SELECT unit_price FROM products WHERE tenant_id = $1 AND id = $2 AND is_active = true`, [tenantId, productId] );
        if (!productResult.rowCount) throw new AppError('Product not found or inactive', 404);
        
        const unitPrice = productResult.rows[0].unit_price;

      await client.query( `INSERT INTO order_items (tenant_id, order_id, product_id, quantity, unit_price, line_total)
    VALUES ($1, $2, $3, $4, $5, $4::integer * $5::numeric)
    ON CONFLICT (order_id, product_id) DO UPDATE
    SET quantity = order_items.quantity + EXCLUDED.quantity,
        line_total = (order_items.quantity + EXCLUDED.quantity) * order_items.unit_price`,
    [tenantId, orderId, productId, quantity, unitPrice] );
        await updateOrderTotalOnClient(client, tenantId, orderId);
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

export const updateOrderItem = async ( tenantId: number, orderId: number, itemId: number, quantity: number ): Promise<void> => {
    if (!Number.isInteger(quantity) || quantity <= 0) throw new AppError('Quantity must be a positive integer', 400);
    
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await getPendingOrderOnClient(client, tenantId, orderId);
        const result = await client.query( `UPDATE order_items SET quantity = $1, line_total = $1::integer * unit_price WHERE tenant_id = $2 AND order_id = $3 AND id = $4 RETURNING id`,
    [quantity, tenantId, orderId, itemId] );
        if (!result.rowCount) throw new AppError('Order item not found', 404);
        await updateOrderTotalOnClient(client, tenantId, orderId);
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

export const removeOrderItem = async ( tenantId: number, orderId: number, itemId: number ): Promise<void> => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await getPendingOrderOnClient(client, tenantId, orderId);
        const result = await client.query( `DELETE FROM order_items WHERE tenant_id = $1 AND order_id = $2 AND id = $3 RETURNING id`, [tenantId, orderId, itemId] );

        if (!result.rowCount) throw new AppError('Order item not found', 404);
        

        await updateOrderTotalOnClient(client, tenantId, orderId);
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};



export const confirmOrder = async ( tenantId: number, orderId: number ): Promise<Order> => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const orderResult = await client.query( `SELECT id, warehouse_id AS "warehouseId", status FROM orders WHERE tenant_id = $1 AND id = $2 FOR UPDATE`, [tenantId, orderId] );
        if (!orderResult.rowCount) throw new AppError('Order not found', 404);
        const order = orderResult.rows[0];
        if (order.status !== 'pending') throw new AppError('Only pending orders can be confirmed', 400);
        const itemsResult = await client.query( `SELECT product_id AS "productId", quantity FROM order_items WHERE tenant_id = $1 AND order_id = $2 ORDER BY product_id`, [tenantId, orderId] );
        if (!itemsResult.rowCount) throw new AppError('Cannot confirm an empty order', 400)
        for (const item of itemsResult.rows) await reserveInventoryOnClient( client, tenantId, order.warehouseId, item.productId, item.quantity );
        const result = await client.query( `UPDATE orders SET status = 'confirmed', updated_at = NOW() WHERE tenant_id = $1 AND id = $2 RETURNING ${ORDER_COLUMNS}`, [tenantId, orderId] );
        await client.query('COMMIT');
        return result.rows[0];
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};



export const cancelOrder = async ( tenantId: number, orderId: number ): Promise<Order> => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const orderResult = await client.query( `SELECT warehouse_id AS "warehouseId", status FROM orders WHERE tenant_id = $1 AND id = $2 FOR UPDATE`, [tenantId, orderId] );
        if (!orderResult.rowCount) throw new AppError('Order not found', 404);
        const order = orderResult.rows[0];
        if (!['pending', 'confirmed', 'packed'].includes(order.status)) throw new AppError( 'This order cannot be cancelled', 400 );
        if (order.status === 'confirmed' || order.status === 'packed') {
            const itemsResult = await client.query( `SELECT product_id AS "productId", quantity FROM order_items WHERE tenant_id = $1 AND order_id = $2 ORDER BY product_id`, [tenantId, orderId] );
            for (const item of itemsResult.rows) await releaseInventoryOnClient( client, tenantId, order.warehouseId, item.productId, item.quantity );
        }
        const result = await client.query( `UPDATE orders SET status = 'cancelled', updated_at = NOW() WHERE tenant_id = $1 AND id = $2 RETURNING ${ORDER_COLUMNS}`, [tenantId, orderId] );
        await client.query('COMMIT');
        return result.rows[0];
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};



export const packOrder = async ( tenantId: number, orderId: number ): Promise<Order> => {
    const result = await pool.query( `UPDATE orders SET status = 'packed', updated_at = NOW() WHERE tenant_id = $1 AND id = $2 AND status = 'confirmed' RETURNING ${ORDER_COLUMNS}`, [tenantId, orderId] );
    if (!result.rowCount) {
        const exists = await pool.query( 'SELECT id FROM orders WHERE tenant_id = $1 AND id = $2', [tenantId, orderId] );
        if (!exists.rowCount) throw new AppError('Order not found', 404);
        throw new AppError('Only confirmed orders can be packed', 400);
    }
    return result.rows[0];
};


export const dispatchOrder = async ( tenantId: number, orderId: number, userId: number ): Promise<Order> => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const orderResult = await client.query( `SELECT warehouse_id AS "warehouseId", status FROM orders WHERE tenant_id = $1 AND id = $2 FOR UPDATE`, [tenantId, orderId] );
        if (!orderResult.rowCount) throw new AppError('Order not found', 404);
        const order = orderResult.rows[0];
        if (order.status !== 'packed') throw new AppError('Only packed orders can be dispatched', 400);
        const itemsResult = await client.query( `SELECT product_id AS "productId", quantity FROM order_items WHERE tenant_id = $1 AND order_id = $2 ORDER BY product_id`, [tenantId, orderId] );

        for (const item of itemsResult.rows) {
            const inventoryResult = await client.query( `UPDATE inventory
                SET quantity = quantity - $1, reserved_quantity = reserved_quantity - $1, updated_at = NOW()
                WHERE tenant_id = $2 AND warehouse_id = $3 AND product_id = $4 AND quantity >= $1 AND reserved_quantity >= $1
                RETURNING id`, [ item.quantity, tenantId, order.warehouseId, item.productId ] );
            if (!inventoryResult.rowCount) throw new AppError( 'Unable to dispatch: inventory reservation is inconsistent', 400 );

            await client.query( `INSERT INTO stock_movements (tenant_id, warehouse_id, product_id, change_quantity, reason, reference_type, reference_id, created_by) VALUES ($1, $2, $3, $4, 'sale', 'order', $5, $6)`, [ tenantId, order.warehouseId, item.productId, -item.quantity, orderId, userId ] );
        }

        const result = await client.query( `UPDATE orders SET status = 'dispatched', updated_at = NOW() WHERE tenant_id = $1 AND id = $2 RETURNING ${ORDER_COLUMNS}`, [tenantId, orderId] );
        await client.query('COMMIT');
        return result.rows[0];
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};



export const deliverOrder = async ( tenantId: number, orderId: number ): Promise<Order> => {
    const result = await pool.query( `UPDATE orders SET status = 'delivered', updated_at = NOW() WHERE tenant_id = $1 AND id = $2 AND status = 'dispatched' RETURNING ${ORDER_COLUMNS}`, [tenantId, orderId] );

    if (!result.rowCount) {
        const exists = await pool.query( 'SELECT id FROM orders WHERE tenant_id = $1 AND id = $2', [tenantId, orderId] );
        if (!exists.rowCount) throw new AppError('Order not found', 404);
        throw new AppError('Only dispatched orders can be delivered', 400);
    }
    return result.rows[0];
};
