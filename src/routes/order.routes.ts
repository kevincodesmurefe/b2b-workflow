
import { Router } from 'express';
import { verifyAccessToken } from '../middleware/verifyToken.middleware';
import { requireRole } from '../middleware/requireRole.middleware';
import * as orderControllers from '../controllers/order.controllers';

const router = Router();

router.use(verifyAccessToken, requireRole('super_admin', 'business_admin', 'warehouse_manager', 'sales_rep', 'delivery_agent'));

router.post('/', orderControllers.createOrderController);
router.get('/:id', orderControllers.getOrderController);

router.post('/:id/items', orderControllers.addOrderItemController);
router.patch('/:id/items/:itemId', orderControllers.updateOrderItemController);
router.delete('/:id/items/:itemId', orderControllers.removeOrderItemController);

router.patch('/:id/confirm', orderControllers.confirmOrderController);
router.patch('/:id/cancel', orderControllers.cancelOrderController);
router.patch('/:id/pack', orderControllers.packOrderController);
router.patch('/:id/dispatch', orderControllers.dispatchOrderController);
router.patch('/:id/deliver', orderControllers.deliverOrderController);

export default router;
