
import { Router } from 'express';
import { verifyAccessToken } from '../middleware/verifyToken.middleware';
import { requireRole } from '../middleware/requireRole.middleware';
import * as orderControllers from '../controllers/order.controllers';

const router = Router();

router.use(verifyAccessToken);

const admins = ['super_admin', 'business_admin'] as const;
const sales = [...admins, 'sales_rep'] as const;
const warehouse = [...admins, 'warehouse_manager'] as const;
const delivery = [...admins, 'delivery_agent'] as const;
const all = [...admins, 'sales_rep', 'warehouse_manager', 'delivery_agent'] as const;

router.post('/', requireRole(...sales), orderControllers.createOrderController);
router.get('/:id', requireRole(...all), orderControllers.getOrderController);

router.post('/:id/items', requireRole(...sales), orderControllers.addOrderItemController);
router.patch('/:id/items/:itemId', requireRole(...sales), orderControllers.updateOrderItemController);
router.delete('/:id/items/:itemId', requireRole(...sales), orderControllers.removeOrderItemController);

router.patch('/:id/confirm', requireRole(...warehouse), orderControllers.confirmOrderController);
router.patch('/:id/cancel', requireRole(...sales), orderControllers.cancelOrderController);
router.patch('/:id/pack', requireRole(...warehouse), orderControllers.packOrderController);
router.patch('/:id/dispatch', requireRole(...warehouse), orderControllers.dispatchOrderController);
router.patch('/:id/deliver', requireRole(...delivery), orderControllers.deliverOrderController);

export default router;
