
import { Request, Response, NextFunction } from 'express';
import { createCustomerService, getCustomersService, getCustomerService, updateCustomerService, deactivateCustomerService, reactivateCustomerService } from '../services/customer.services';

interface CreateCustomerBody {
    businessName: string;
    contactPhone?: string | null;
    contactEmail?: string | null;
    address?: string | null;
}

interface UpdateCustomerBody {
    businessName?: string;
    contactPhone?: string | null;
    contactEmail?: string | null;
    address?: string | null;
}

interface CustomerParams {
    id: string;
}

interface GetCustomersQuery {
    isActive?: string;
}

export const createCustomerController = async (req: Request<{}, {}, CreateCustomerBody>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const { businessName, contactPhone, contactEmail, address } = req.body;

    try {
        const result = await createCustomerService(tenantId, businessName, contactPhone ?? null, contactEmail ?? null, address ?? null);
        res.status(201).json({ message: 'Customer created successfully', result });
    } catch (error) {
        next(error);
    }
}

export const getCustomersController = async (req: Request<{}, {}, {}, GetCustomersQuery>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const { isActive } = req.query;

    if (isActive !== undefined && !['true', 'false'].includes(isActive)) { res.status(400).json({ message: 'Invalid isActive value' }); return; }

    try {
        const result = await getCustomersService(tenantId, isActive === undefined ? undefined : isActive === 'true');
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
}

export const getCustomerController = async (req: Request<CustomerParams>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ message: 'Invalid customer ID' }); return; }

    try {
        const result = await getCustomerService(tenantId, id);
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
}

export const updateCustomerController = async (req: Request<CustomerParams, {}, UpdateCustomerBody>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const id = Number(req.params.id);
    const { businessName, contactPhone, contactEmail, address } = req.body;

    if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ message: 'Invalid customer ID' }); return; }

    try {
        const result = await updateCustomerService(id, tenantId, businessName, contactPhone, contactEmail, address);
        res.status(200).json({ message: 'Customer updated successfully', result });
    } catch (error) {
        next(error);
    }
}

export const deactivateCustomerController = async (req: Request<CustomerParams>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ message: 'Invalid customer ID' }); return; }

    try {
        await deactivateCustomerService(id, tenantId);
        res.status(200).json({ message: 'Customer deactivated successfully' });
    } catch (error) {
        next(error);
    }
}

export const reactivateCustomerController = async (req: Request<CustomerParams>, res: Response, next: NextFunction): Promise<void> => {
    const { tenantId } = req.user!;
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ message: 'Invalid customer ID' }); return; }

    try {
        await reactivateCustomerService(id, tenantId);
        res.status(200).json({ message: 'Customer reactivated successfully' });
    } catch (error) {
        next(error);
    }
}
