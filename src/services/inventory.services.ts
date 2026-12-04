
import { AppError } from "../utils/appError";
import { adjustInventory, getInventory, Inventory, transferStock } from "../models/inventory.models";
import { get } from "../models/warehouse.models";
import { get as getProduct } from "../models/product.models";

type InventoryReason = 'purchase' | 'sale' | 'transfer_in' | 'transfer_out' | 'adjustment' | 'return';

export const adjustInventoryService = async (tenantId: number, warehouseId: number, productId: number, changeQuantity: number, reason: InventoryReason): Promise<void> => {

    if (!Number.isInteger(changeQuantity) || changeQuantity === 0) throw new AppError('Quantity must be a non-zero integer', 400);
    if (!Number.isInteger(tenantId) || !Number.isInteger(warehouseId) || !Number.isInteger(productId) || tenantId <= 0 || warehouseId <= 0 || productId <= 0)  throw new AppError('Invalid inventory identifiers', 400);
    if ((reason === 'purchase' || reason === 'return' || reason === 'transfer_in') && changeQuantity < 0)  throw new AppError(`${reason} quantity must be positive`, 400);
    if ((reason === 'sale' || reason === 'transfer_out') && changeQuantity > 0)    throw new AppError(`${reason} quantity must be negative`, 400);
    const product = await getProduct(tenantId, productId, true);
    if (!product.length) throw new AppError('Active product not found', 404);

    const exists = await get(tenantId, warehouseId, true);

    if (!exists.length) throw new AppError('Warehouse not found', 404);
    await adjustInventory(tenantId, warehouseId, productId, changeQuantity, reason);
}

export const getInventoryService = async (tenantId: number, warehouseId?: number, productId?: number): Promise<Inventory[]> => {
    return getInventory(tenantId, warehouseId, productId);
}

export const transferStockService = async (userId: number, tenantId: number, productId: number, fromWarehouseId: number, toWarehouseId: number, quantity: number) => {
    console.log({
    userId, tenantId, productId, fromWarehouseId, toWarehouseId,
    types: {
        userId: typeof userId,
        tenantId: typeof tenantId,
        productId: typeof productId,
        fromWarehouseId: typeof fromWarehouseId,
        toWarehouseId: typeof toWarehouseId
    }
});
    if (fromWarehouseId === toWarehouseId)  throw new AppError('Transfer warehouses must be different', 400);
    if (!Number.isInteger(quantity) || quantity <= 0)  throw new AppError('Transfer quantity must be a positive integer', 400);
    if (!Number.isInteger(tenantId) || !Number.isInteger(userId) || !Number.isInteger(productId) || !Number.isInteger(fromWarehouseId) || !Number.isInteger(toWarehouseId) || tenantId <= 0 || userId <= 0 || productId <= 0 || fromWarehouseId <= 0 || toWarehouseId <= 0) {
        throw new AppError('Invalid transfer identifiers', 400);
    }
    const product = await getProduct(tenantId, productId, true);
    if (!product.length) throw new AppError('Active product not found', 404);

    const fromWarehouse = await get(tenantId, fromWarehouseId, true);
    const toWarehouse = await get(tenantId, toWarehouseId, true);

    if (!fromWarehouse.length || !toWarehouse.length)  throw new AppError('One or both warehouses not found', 404);
    return transferStock(userId, tenantId, productId, fromWarehouseId, toWarehouseId, quantity);
}
