
import { AppError } from '../utils/appError';
import { create, get, update, deactivate, reactivate, Customer } from '../models/customer.models';

export const createCustomerService = async (tenantId: number, businessName: string, contactPhone: string | null, contactEmail: string | null, address: string | null): Promise<Customer> => {
    if (!businessName || !businessName.trim()) { throw new AppError('Business name is required', 400); }
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) { throw new AppError('Invalid email address', 400); }

    return await create(tenantId, businessName.trim(), contactPhone?.trim() || null, contactEmail?.trim().toLowerCase() || null, address?.trim() || null);
}

export const getCustomersService = async (tenantId: number, isActive?: boolean): Promise<Customer[]> => {
    return await get(tenantId, undefined, isActive);
}

export const getCustomerService = async (tenantId: number, id: number): Promise<Customer> => {
    const result = await get(tenantId, id);
    if (!result.length) { throw new AppError('Customer not found', 404); }
    return result[0];
}

export const updateCustomerService = async (id: number, tenantId: number, businessName?: string, contactPhone?: string | null, contactEmail?: string | null, address?: string | null): Promise<Customer> => {
    if (businessName !== undefined && !businessName.trim()) { throw new AppError('Business name cannot be empty', 400); }
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) { throw new AppError('Invalid email address', 400); }

    const result = await update(id, tenantId, businessName?.trim(), contactPhone === undefined ? undefined : contactPhone?.trim() || null, contactEmail === undefined ? undefined : contactEmail?.trim().toLowerCase() || null, address === undefined ? undefined : address?.trim() || null);
    if (!result) { throw new AppError('Customer not found or no changes provided', 404); }
    return result;
}

export const deactivateCustomerService = async (id: number, tenantId: number): Promise<void> => {
    const result = await deactivate(id, tenantId);
    if (!result) { throw new AppError('Customer not found', 404); }
}

export const reactivateCustomerService = async (id: number, tenantId: number): Promise<void> => {
    const result = await reactivate(id, tenantId);
    if (!result) { throw new AppError('Customer not found', 404); }
}

