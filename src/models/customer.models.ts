import { pool } from '../db/pool';

export interface Customer {
    id: number;
    tenantId: number;
    businessName: string;
    contactPhone: string | null;
    contactEmail: string | null;
    address: string | null;
    isActive: boolean;
    createdAt: string;
}

const CUSTOMER_COLUMNS = `id, tenant_id as "tenantId", business_name as "businessName", contact_phone as "contactPhone", contact_email as "contactEmail", address, is_active as "isActive", created_at as "createdAt"`;

export const create = async (tenantId: number, businessName: string, contactPhone: string | null, contactEmail: string | null, address: string | null): Promise<Customer> => {
    const result = await pool.query(`INSERT INTO customers (tenant_id, business_name, contact_phone, contact_email, address) VALUES ($1, $2, $3, $4, $5) RETURNING ${CUSTOMER_COLUMNS}`, [tenantId, businessName, contactPhone, contactEmail, address]);
    return result.rows[0];
}

export const get = async (tenantId: number, id?: number, isActive?: boolean): Promise<Customer[]> => {
    const conditions: string[] = ["tenant_id = $1"];
    const params: (number | boolean)[] = [tenantId];

    if (id !== undefined) { params.push(id); conditions.push(`id = $${params.length}`); }
    if (isActive !== undefined) { params.push(isActive); conditions.push(`is_active = $${params.length}`); }

    const result = await pool.query(`SELECT ${CUSTOMER_COLUMNS} FROM customers WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC`, params);
    return result.rows;
}

export const update = async (id: number, tenantId: number, businessName?: string, contactPhone?: string | null, contactEmail?: string | null, address?: string | null): Promise<Customer | null> => {
    const updates: string[] = [];
    const params: (string | number | null)[] = [];

    if (businessName !== undefined) { params.push(businessName); updates.push(`business_name = $${params.length}`); }
    if (contactPhone !== undefined) { params.push(contactPhone); updates.push(`contact_phone = $${params.length}`); }
    if (contactEmail !== undefined) { params.push(contactEmail); updates.push(`contact_email = $${params.length}`); }
    if (address !== undefined) { params.push(address); updates.push(`address = $${params.length}`); }

    if (updates.length === 0) { return null; }

    params.push(id, tenantId);
    const result = await pool.query(`UPDATE customers SET ${updates.join(', ')} WHERE id = $${params.length - 1} AND tenant_id = $${params.length} RETURNING ${CUSTOMER_COLUMNS}`, params);
    return result.rows[0] ?? null;
}

export const deactivate = async (id: number, tenantId: number): Promise<boolean> => {
    const result = await pool.query(`UPDATE customers SET is_active = false WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
    return (result.rowCount ?? 0) > 0;
}

export const reactivate = async (id: number, tenantId: number): Promise<boolean> => {
    const result = await pool.query(`UPDATE customers SET is_active = true WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
    return (result.rowCount ?? 0) > 0;
}
