import { Router } from 'express';
import { verifyAccessToken } from '../middleware/verifyToken.middleware';
import { requireRole } from '../middleware/requireRole.middleware';
import * as customerControllers from '../controllers/customer.controllers';

const router = Router();

router.use(verifyAccessToken, requireRole('super_admin', 'business_admin', 'sales_rep'));

router.post('/', customerControllers.createCustomerController);
router.get('/', customerControllers.getCustomersController);
router.get('/:id', customerControllers.getCustomerController);
router.patch('/:id', customerControllers.updateCustomerController);
router.patch('/:id/deactivate', customerControllers.deactivateCustomerController);
router.patch('/:id/reactivate', customerControllers.reactivateCustomerController);

export default router;