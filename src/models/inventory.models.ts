
import { PoolClient } from 'pg';
import { pool } from '../db/pool';
import { AppError } from '../utils/appError';

type InventoryReason = 'purchase' | 'sale' | 'transfer_in' | 'transfer_out' | 'adjustment' | 'return';

const adjustInventoryOnClient = async (client: PoolClient, tenantId: number, warehouseId: number, productId: number, changeQuantity: number, reason: InventoryReason): Promise<void> => {
    const inventoryResult = await client.query(
        `SELECT quantity, reserved_quantity FROM inventory
        WHERE tenant_id = $1 AND warehouse_id = $2 AND product_id = $3
        FOR UPDATE`,
        [tenantId, warehouseId, productId]
    );

    const inventory = inventoryResult.rows[0];

    if (inventory) {
        const newQuantity = inventory.quantity + changeQuantity;

        if (newQuantity < 0) {
    throw new AppError('Insufficient inventory', 400);
}

if (newQuantity < inventory.reserved_quantity) {
    throw new AppError('Cannot remove stock that is reserved for orders', 400);
}

        await client.query(
            `UPDATE inventory SET quantity = quantity + $1, updated_at = NOW()
            WHERE tenant_id = $2 AND warehouse_id = $3 AND product_id = $4`,
            [changeQuantity, tenantId, warehouseId, productId]
        );
    } else {
        if (changeQuantity < 0) throw new AppError('Insufficient inventory', 400);

        await client.query(
            `INSERT INTO inventory (tenant_id, warehouse_id, product_id, quantity)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (warehouse_id, product_id)
            DO UPDATE SET quantity = inventory.quantity + EXCLUDED.quantity, updated_at = NOW()`,
            [tenantId, warehouseId, productId, changeQuantity]
        );
    }

    await client.query(
        `INSERT INTO stock_movements (tenant_id, warehouse_id, product_id, change_quantity, reason)
        VALUES ($1, $2, $3, $4, $5)`,
        [tenantId, warehouseId, productId, changeQuantity, reason]
    );
};

export const adjustInventory = async (tenantId: number, warehouseId: number, productId: number, changeQuantity: number, reason: InventoryReason): Promise<void> => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        await adjustInventoryOnClient(client, tenantId, warehouseId, productId, changeQuantity, reason);
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

export const reserveInventoryOnClient = async (client: PoolClient, tenantId: number, warehouseId: number, productId: number, quantity: number): Promise<void> => {
    const result = await client.query(
        `UPDATE inventory
        SET reserved_quantity = reserved_quantity + $1, updated_at = NOW()
        WHERE tenant_id = $2 AND warehouse_id = $3 AND product_id = $4
        AND quantity - reserved_quantity >= $1
        RETURNING id`,
        [quantity, tenantId, warehouseId, productId]
    );

    if (!result.rowCount) throw new AppError('Insufficient available inventory', 400);
};

export const releaseInventoryOnClient = async (client: PoolClient, tenantId: number, warehouseId: number, productId: number, quantity: number): Promise<void> => {
    const result = await client.query(
        `UPDATE inventory
        SET reserved_quantity = reserved_quantity - $1, updated_at = NOW()
        WHERE tenant_id = $2 AND warehouse_id = $3 AND product_id = $4
        AND reserved_quantity >= $1
        RETURNING id`,
        [quantity, tenantId, warehouseId, productId]
    );

    if (!result.rowCount) throw new AppError('Insufficient reserved inventory to release', 400);
};


export const transferStock = async (userId: number, tenantId: number, productId: number, fromWarehouseId: number, toWarehouseId: number, quantity: number) => {
    if (fromWarehouseId === toWarehouseId) {
        throw new AppError('Source and destination warehouses must be different', 400);
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new AppError('Transfer quantity must be a positive integer', 400);
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const warehouseIds = [fromWarehouseId, toWarehouseId].sort((a, b) => a - b);

        for (const warehouseId of warehouseIds) {
            await client.query(
                `INSERT INTO inventory (tenant_id, warehouse_id, product_id, quantity)
                VALUES ($1, $2, $3, 0)
                ON CONFLICT (warehouse_id, product_id) DO NOTHING`,
                [tenantId, warehouseId, productId]
            );

            const inventoryResult = await client.query(
                `SELECT id FROM inventory
                WHERE tenant_id = $1 AND warehouse_id = $2 AND product_id = $3
                FOR UPDATE`,
                [tenantId, warehouseId, productId]
            );

            if (!inventoryResult.rowCount) {
                throw new AppError('Inventory record not found', 404);
            }
        }

        const result = await client.query(
            `INSERT INTO inventory_transfers (tenant_id, product_id, from_warehouse_id, to_warehouse_id, quantity, created_by)
            VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
            [tenantId, productId, fromWarehouseId, toWarehouseId, quantity, userId]
        );

        await adjustInventoryOnClient(client, tenantId, fromWarehouseId, productId, -quantity, 'transfer_out');
        await adjustInventoryOnClient(client, tenantId, toWarehouseId, productId, quantity, 'transfer_in');

        await client.query('COMMIT');
        return result.rows[0];
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};


export interface Inventory {
    id: number;
    warehouseId: number;
    productName: string;
    sku: string;
    quantity: number;
    reservedQuantity: number;
    availableQuantity: number;
    reorderLevel: number;
    updatedAt: string;
}

export const getInventory = async (tenantId: number, warehouseId?: number, productId?: number): Promise<Inventory[]> => {
    let query = `
        SELECT inventory.id, inventory.warehouse_id AS "warehouseId",
        products.name AS "productName", products.sku, inventory.quantity,
        inventory.reserved_quantity AS "reservedQuantity",
        (inventory.quantity - inventory.reserved_quantity) AS "availableQuantity",
        inventory.reorder_level AS "reorderLevel", inventory.updated_at AS "updatedAt"
        FROM inventory
        JOIN products ON inventory.product_id = products.id AND inventory.tenant_id = products.tenant_id
        WHERE inventory.tenant_id = $1
    `;
    const values: number[] = [tenantId];
    if (warehouseId !== undefined) {
        values.push(warehouseId);
        query += ` AND inventory.warehouse_id = $${values.length}`;
    }

    if (productId !== undefined) {
        values.push(productId);
        query += ` AND inventory.product_id = $${values.length}`;
    }
    query += ` ORDER BY inventory.updated_at DESC`;
    const result = await pool.query(query, values);
    return result.rows;
};
