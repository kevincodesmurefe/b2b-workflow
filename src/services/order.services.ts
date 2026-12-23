import { notificationQueue } from '../queue/notification.queue';
import * as orderModel from '../models/orders.models';
import { AppError } from '../utils/appError';

export const createOrder = async (tenantId: number, customerId: number, warehouseId: number, userId: number): Promise<orderModel.Order> => {
    if (!Number.isInteger(customerId) || customerId <= 0) throw new AppError('Invalid customer ID', 400);
    if (!Number.isInteger(warehouseId) || warehouseId <= 0) throw new AppError('Invalid warehouse ID', 400);

    const result =  await orderModel.createOrder(tenantId, customerId, warehouseId, userId);
    try {
       const job =  await notificationQueue.add('order-created',{ customerId: result.customerId, orderId: result.id, operation: 'create', tenantId: result.tenantId } );
console.log("Job added:", job.id);

    } catch (error) {
        console.error("Failed to queue notification:", error);
    }

    return result;
};

export const getOrder = async ( tenantId: number, orderId: number ): Promise<orderModel.OrderDetails> => {
    if (!Number.isInteger(orderId) || orderId <= 0)  throw new AppError('Invalid order ID', 400);
    return await orderModel.getOrder(tenantId, orderId);
};

export const addOrderItem = async ( tenantId: number, orderId: number, productId: number, quantity: number ): Promise<void> => {
    if (!Number.isInteger(orderId) || orderId <= 0) throw new AppError('Invalid order ID', 400);
    if (!Number.isInteger(productId) || productId <= 0) throw new AppError('Invalid product ID', 400);
    if (!Number.isInteger(quantity) || quantity <= 0) throw new AppError('Quantity must be a positive integer', 400);
    return await orderModel.addOrderItem( tenantId, orderId, productId, quantity );
};

export const updateOrderItem = async ( tenantId: number, orderId: number, itemId: number, quantity: number ): Promise<void> => {
    if (!Number.isInteger(orderId) || orderId <= 0) throw new AppError('Invalid order ID', 400);
    if (!Number.isInteger(itemId) || itemId <= 0) throw new AppError('Invalid order item ID', 400);
    if (!Number.isInteger(quantity) || quantity <= 0) throw new AppError('Quantity must be a positive integer', 400);
    return await orderModel.updateOrderItem( tenantId, orderId, itemId, quantity );
};

export const removeOrderItem = async ( tenantId: number, orderId: number, itemId: number ): Promise<void> => {
    if (!Number.isInteger(orderId) || orderId <= 0) throw new AppError('Invalid order ID', 400);
    if (!Number.isInteger(itemId) || itemId <= 0) throw new AppError('Invalid order item ID', 400);
    return await orderModel.removeOrderItem( tenantId, orderId, itemId );
};


export const confirmOrder = async ( tenantId: number, orderId: number ): Promise<orderModel.Order> => {
    if (!Number.isInteger(orderId) || orderId <= 0) throw new AppError('Invalid order ID', 400);
    return await orderModel.confirmOrder(tenantId, orderId);
};


export const cancelOrder = async ( tenantId: number, orderId: number ): Promise<orderModel.Order> => {
    if (!Number.isInteger(orderId) || orderId <= 0) throw new AppError('Invalid order ID', 400);
    const result = await orderModel.cancelOrder(tenantId, orderId);
     try {
       const job =  await notificationQueue.add('send-email',{ customerId: result.customerId, orderId: result.id, operation: 'cancel' },
          {
    attempts: 3,
    backoff: {
        type: 'exponential',
        delay: 2000
    } 
});
console.log("Job added:", job.id);

    } catch (error) {
        console.error("Failed to queue notification:", error);
    }

    return result;
};


export const packOrder = async ( tenantId: number, orderId: number ): Promise<orderModel.Order> => {
    if (!Number.isInteger(orderId) || orderId <= 0) throw new AppError('Invalid order ID', 400);
    return await orderModel.packOrder(tenantId, orderId);
};

export const dispatchOrder = async ( tenantId: number, orderId: number, userId: number): Promise<orderModel.Order> => {
    if (!Number.isInteger(orderId) || orderId <= 0) throw new AppError('Invalid order ID', 400);
    if (!Number.isInteger(userId) || userId <= 0) throw new AppError('Invalid user ID', 400);
    return await orderModel.dispatchOrder(tenantId, orderId, userId);
};

export const deliverOrder = async ( tenantId: number, orderId: number ): Promise<orderModel.Order> => {
    if (!Number.isInteger(orderId) || orderId <= 0) throw new AppError('Invalid order ID', 400);
    return await orderModel.deliverOrder(tenantId, orderId);
};
