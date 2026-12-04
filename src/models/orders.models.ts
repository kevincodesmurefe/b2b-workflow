import { PoolClient } from 'pg';
import { pool } from '../db/pool';

const ORDERS_COLUMNS = ' id , tenant_id as "tenantId", customer_id as "customerId" , warehouse_id as "warehouseId", status , total_amount as "totalAmount" , created_by as "createdBy", created_at as "createdAt", updated_at as "updatedAt"';

export interface Order {
    id: number;
    
}