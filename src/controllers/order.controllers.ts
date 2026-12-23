
import { Request, Response, NextFunction } from 'express';

import * as orderServices from '../services/order.services';

interface OrderId extends Record<string, string> {
    id: string;
}

interface OrderItemId extends Record<string, string> {
    id: string;
    itemId: string;
}

interface CreateOrderBody {
    customerId: number;
    warehouseId: number;
}

interface AddOrderItemBody {
    productId: number;
    quantity: number;
}

interface UpdateOrderItemBody {
    quantity: number;
}

export const createOrderController = async (req: Request<{}, {}, CreateOrderBody>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId, userId } = req.user!;
    const { customerId, warehouseId } = req.body;

    if (!customerId || !warehouseId) { res.status(400).json({message: 'Customer and warehouse are required'}); return; }

    try {
        const result = await orderServices.createOrder(tenantId, customerId, warehouseId, userId);
        res.status(201).json(result);
        return;
    } catch (error) {
        next(error);
    }
}

export const getOrderController = async (req: Request<OrderId>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const { id } = req.params;

    try {
        const result = await orderServices.getOrder(tenantId, Number(id));
        res.status(200).json(result);
        return;
    } catch (error) {
        next(error);
    }
}

export const addOrderItemController = async (req: Request<OrderId, {}, AddOrderItemBody>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const { id } = req.params;
    const { productId, quantity } = req.body;

    if (!productId || !quantity) { res.status(400).json({message: 'Product and quantity are required'}); return; }

    try {
        await orderServices.addOrderItem(tenantId, Number(id), productId, quantity);
        res.status(200).json({message: 'Item added to order'});
        return;
    } catch (error) {
        next(error);
    }
}

export const updateOrderItemController = async (req: Request<OrderItemId, {}, UpdateOrderItemBody>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const { id, itemId } = req.params;
    const { quantity } = req.body;

    if (!quantity) { res.status(400).json({message: 'Quantity is required'}); return; }

    try {
        await orderServices.updateOrderItem(tenantId, Number(id), Number(itemId), quantity);
        res.status(200).json({message: 'Order item updated'});
        return;
    } catch (error) {
        next(error);
    }
}

export const removeOrderItemController = async (req: Request<OrderItemId>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const { id, itemId } = req.params;

    try {
        await orderServices.removeOrderItem(tenantId, Number(id), Number(itemId));
        res.status(200).json({message: 'Order item removed'});
        return;
    } catch (error) {
        next(error);
    }
}

export const confirmOrderController = async (req: Request<OrderId>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const { id } = req.params;

    try {
        const result = await orderServices.confirmOrder(tenantId, Number(id));
        res.status(200).json(result);
        return;
    } catch (error) {
        next(error);
    }
}

export const cancelOrderController = async (req: Request<OrderId>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const { id } = req.params;

    try {
        const result = await orderServices.cancelOrder(tenantId, Number(id));
        res.status(200).json(result);
        return;
    } catch (error) {
        next(error);
    }
}

export const packOrderController = async (req: Request<OrderId>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const { id } = req.params;

    try {
        const result = await orderServices.packOrder(tenantId, Number(id));
        res.status(200).json(result);
        return;
    } catch (error) {
        next(error);
    }
}

export const dispatchOrderController = async (req: Request<OrderId>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId, userId } = req.user!;
    const { id } = req.params;

    try {
        const result = await orderServices.dispatchOrder(tenantId, Number(id), Number(userId));
        res.status(200).json(result);
        return;
    } catch (error) {
        next(error);
    }
}

export const deliverOrderController = async (req: Request<OrderId>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const { id } = req.params;

    try {
        const result = await orderServices.deliverOrder(tenantId, Number(id));
        res.status(200).json(result);
        return;
    } catch (error) {
        next(error);
    }
}
