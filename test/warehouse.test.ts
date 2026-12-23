
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import app from '../src/app';
import { pool } from '../src/db/pool';
import { config } from '../src/config/env.config';

describe('Warehouse integration tests', () => {
    let businessAdminToken = '';
    let deliveryAgentToken = '';
    let testTenant = 0;
    let otherTenant = 0;
    let testWarehouseId = 0;
    let otherWarehouseId = 0;
    let createdWarehouses: number[] = [];

    const password = 'password@1234!';
    const businessEmail = `business-${crypto.randomUUID()}@example.com`;
    const deliveryEmail = `delivery-${crypto.randomUUID()}@example.com`;

    const login = async (email: string) => {
        const response = await request(app)
            .post('/auth/login')
            .send({ email, password });

        expect(response.status).toBe(200);
        return response.body.accessToken as string;
    };

    beforeAll(async () => {
        if (config.nodeEnv !== 'test' || config.db.dbName !== 'b2b_workflow_test') {
            throw new Error('Tests must use the b2b_workflow_test database');
        }

        const tenant = await pool.query(
            `INSERT INTO tenants (name) VALUES ($1) RETURNING id`,
            ['Warehouse Test Tenant']
        );
        testTenant = Number(tenant.rows[0].id);

        const secondTenant = await pool.query(
            `INSERT INTO tenants (name) VALUES ($1) RETURNING id`,
            ['Other Warehouse Test Tenant']
        );
        otherTenant = Number(secondTenant.rows[0].id);

        const passwordHash = await bcrypt.hash(password, config.saltRounds);

        await pool.query(
            `INSERT INTO users (tenant_id, email, password_hash, role)
             VALUES ($1, $2, $3, $4), ($1, $5, $3, $6)`,
            [testTenant, businessEmail, passwordHash, 'business_admin', deliveryEmail, 'delivery_agent']
        );

        businessAdminToken = await login(businessEmail);
        deliveryAgentToken = await login(deliveryEmail);

        const warehouse = await pool.query(
            `INSERT INTO warehouses (tenant_id, name, address)
             VALUES ($1, $2, $3) RETURNING id`,
            [testTenant, 'Test Warehouse', 'Test Address']
        );
        testWarehouseId = Number(warehouse.rows[0].id);

        const otherWarehouse = await pool.query(
            `INSERT INTO warehouses (tenant_id, name, address)
             VALUES ($1, $2, $3) RETURNING id`,
            [otherTenant, 'Other Tenant Warehouse', 'Other Address']
        );
        otherWarehouseId = Number(otherWarehouse.rows[0].id);
    });

    afterAll(async () => {
        if (createdWarehouses.length) {
            await pool.query(`DELETE FROM warehouses WHERE id = ANY($1)`, [createdWarehouses]);
        }

        if (testWarehouseId) {
            await pool.query(`DELETE FROM warehouses WHERE id = $1`, [testWarehouseId]);
        }

        if (testTenant) {
            await pool.query(`DELETE FROM tenants WHERE id = $1`, [testTenant]);
        }

        if (otherTenant) {
            await pool.query(`DELETE FROM tenants WHERE id = $1`, [otherTenant]);
        }

        await pool.end();
    });

    it('should reject requests without an access token', async () => {
        const response = await request(app).get('/warehouses');

        expect(response.status).toBe(401);
        expect(response.body.message).toBe('Token is required');
    });

    it('should reject users without the required role', async () => {
        const response = await request(app)
            .get('/warehouses')
            .set('Authorization', `Bearer ${deliveryAgentToken}`);

        expect(response.status).toBe(403);
        expect(response.body.message).toBe('Forbidden');
    });

    it('should allow business_admin to retrieve warehouses belonging to their tenant', async () => {
        const response = await request(app)
            .get('/warehouses')
            .set('Authorization', `Bearer ${businessAdminToken}`);

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        expect(response.body.some((warehouse: any) => Number(warehouse.id) === testWarehouseId)).toBe(true);
        expect(response.body.some((warehouse: any) => Number(warehouse.id) === otherWarehouseId)).toBe(false);
    });

    it('should allow business_admin to create warehouses', async () => {
        const response = await request(app)
            .post('/warehouses')
            .set('Authorization', `Bearer ${businessAdminToken}`)
            .send({ name: 'New Warehouse', address: 'New Address' });

        expect(response.status).toBe(201);
        expect(response.body.name).toBe('New Warehouse');
        expect(response.body.address).toBe('New Address');

        createdWarehouses.push(Number(response.body.id));
    });

    it('should reject warehouse creation when the name is missing', async () => {
        const response = await request(app)
            .post('/warehouses')
            .set('Authorization', `Bearer ${businessAdminToken}`)
            .send({ address: 'Some Address' });

        expect(response.status).toBe(400);
        expect(response.body.message).toBe('Name is required');
    });

    it('should allow business_admin to update a warehouse', async () => {
        const response = await request(app)
            .patch(`/warehouses/${testWarehouseId}`)
            .set('Authorization', `Bearer ${businessAdminToken}`)
            .send({ name: 'Updated Warehouse', address: 'Updated Address' });

        expect(response.status).toBe(200);
        expect(response.body.name).toBe('Updated Warehouse');
        expect(response.body.address).toBe('Updated Address');
    });

    it('should prevent a tenant from updating another tenant\'s warehouse', async () => {
        const response = await request(app)
            .patch(`/warehouses/${otherWarehouseId}`)
            .set('Authorization', `Bearer ${businessAdminToken}`)
            .send({ name: 'Unauthorized Update', address: 'Unauthorized Address' });

        expect(response.status).toBe(404);
        expect(response.body.error).toBe('Warehouse not found');
    });

    it('should allow business_admin to deactivate a warehouse', async () => {
        const response = await request(app)
            .patch(`/warehouses/${testWarehouseId}/deactivate`)
            .set('Authorization', `Bearer ${businessAdminToken}`);

        expect(response.status).toBe(200);
        expect(response.body.message).toBe('Warehouse deactivated');

        const check = await request(app)
            .get(`/warehouses?id=${testWarehouseId}&isActive=false`)
            .set('Authorization', `Bearer ${businessAdminToken}`);

        expect(check.status).toBe(200);
        expect(check.body.length).toBe(1);
        expect(check.body[0].isActive).toBe(false);
    });

    it('should allow business_admin to reactivate a warehouse', async () => {
        const response = await request(app)
            .patch(`/warehouses/${testWarehouseId}/reactivate`)
            .set('Authorization', `Bearer ${businessAdminToken}`);

        expect(response.status).toBe(200);
        expect(response.body.message).toBe('Warehouse reactivated');

        const check = await request(app)
            .get(`/warehouses?id=${testWarehouseId}&isActive=true`)
            .set('Authorization', `Bearer ${businessAdminToken}`);

        expect(check.status).toBe(200);
        expect(check.body.length).toBe(1);
        expect(check.body[0].isActive).toBe(true);
    });
});
