import express, { NextFunction } from 'express';
import { Request, Response } from 'express';

const app = express();

app.use(express.json());

import tenantRoutres from './routes/tenant.routes';
import userRoutes from './routes/user.routes';
import authRoutes from './routes/auth.routes';
import resetRoutes from './routes/passowrdReset.routes';
import warehouseRoutes from './routes/warehouse.routes';
import productRoutes from './routes/product.routes';
import customerRoutes from './routes/customer.routes';
import inventoryRoutes from './routes/inventory.routes';
import orderRoutes from './routes/order.routes';
import { errorHandler } from './middleware/errorHandler.middleware';

app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/tenants', tenantRoutres);
app.use('/password/', resetRoutes);
app.use('/warehouses', warehouseRoutes);
app.use('/products', productRoutes);
app.use('/customers', customerRoutes);
app.use('/inventory', inventoryRoutes);
app.use('/orders', orderRoutes);

app.get("/health", (req: Request, res: Response) => { res.status(200).json({ status: "ok" }); });
app.use((req: Request, res: Response, next: NextFunction): void => { res.status(404).json({ message: `route ${req.method} ${req.url} not found` }); });
app.use( errorHandler );

export default app;