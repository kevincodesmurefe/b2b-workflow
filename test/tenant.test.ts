
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import app from '../src/app';
import { pool } from '../src/db/pool';
import { config } from '../src/config/env.config';

describe('Tenant integration tests', () => {
    let platformTenantId = 0;
    let testTenantId = 0;
    let adminToken = '';
    let businessAdminToken = '';

    const password = 'TestPassword123!';
    const adminEmail = `super-${crypto.randomUUID()}@example.com`;
    const businessEmail = `business-${crypto.randomUUID()}@example.com`;
    const tenantName = `Tenant-${crypto.randomUUID()}`;
    const updatedName = `Updated-${crypto.randomUUID()}`;
    const createdTenantIds: number[] = [];

    beforeAll(async () => {
        if (config.nodeEnv !== 'test' || config.db.dbName !== 'b2b_workflow_test') {
            throw new Error('Tests must use the b2b_workflow_test database');
        }

        const tenant = await pool.query( `INSERT INTO tenants (name) VALUES ($1) RETURNING id`, ['Tenant Test Platform'] );

        platformTenantId = Number(tenant.rows[0].id);

        const passwordHash = await bcrypt.hash(password, config.saltRounds);

        await pool.query(
            `INSERT INTO users (tenant_id, email, password_hash, role)
             VALUES ($1, $2, $3, $4), ($1, $5, $3, $6)`,
            [platformTenantId, adminEmail, passwordHash, 'super_admin', businessEmail, 'business_admin']
        );

        const adminLogin = await request(app)
            .post('/auth/login')
            .send({ email: adminEmail, password });

        expect(adminLogin.status).toBe(200);
        adminToken = adminLogin.body.accessToken;

        const businessLogin = await request(app)
            .post('/auth/login')
            .send({ email: businessEmail, password });

        expect(businessLogin.status).toBe(200);
        businessAdminToken = businessLogin.body.accessToken;

        const testTenant = await pool.query(
            `INSERT INTO tenants (name) VALUES ($1) RETURNING id`,
            ['Tenant To Manage']
        );

        testTenantId = Number(testTenant.rows[0].id);
    });

    afterAll(async () => {
        if (createdTenantIds.length) {
            await pool.query(`DELETE FROM tenants WHERE id = ANY($1)`, [createdTenantIds]);
        }

        if (platformTenantId) {
            await pool.query(`DELETE FROM tenants WHERE id = $1`, [platformTenantId]);
        }

        if (testTenantId) {
            await pool.query(`DELETE FROM tenants WHERE id = $1`, [testTenantId]);
        }

        await pool.end();
    });

    it('should reject requests without an access token', async () => {
        const response = await request(app).get('/tenants');

        expect(response.status).toBe(401);
        expect(response.body.message).toBe('Token is required');
    });

    it('should reject users without the super_admin role', async () => {
        const response = await request(app)
            .get('/tenants')
            .set('Authorization', `Bearer ${businessAdminToken}`);

        expect(response.status).toBe(403);
        expect(response.body.message).toBe('Forbidden');
    });

    it('should allow super_admin to retrieve tenants', async () => {
        const response = await request(app)
            .get('/tenants')
            .set('Authorization', `Bearer ${adminToken}`);

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        expect(response.body.some((tenant: { id: string }) => tenant.id === testTenantId.toString())).toBe(true);
    });

    it('should create a tenant', async () => {
        const response = await request(app)
            .post('/tenants')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ name: tenantName });

        expect(response.status).toBe(201);
        expect(response.body.name).toBe(tenantName);
        expect(response.body.isActive).toBe(true);

        createdTenantIds.push(response.body.id);
    });

    it('should filter tenants by ID', async () => {
        const response = await request(app)
            .get(`/tenants?id=${testTenantId}`)
            .set('Authorization', `Bearer ${adminToken}`);

        expect(response.status).toBe(200);
        expect(response.body).toHaveLength(1);
        expect(response.body[0].id).toBe(testTenantId.toString());
    });

    it('should update a tenant name', async () => {
        const response = await request(app)
            .patch(`/tenants/${testTenantId}/update`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ name: updatedName });

        expect(response.status).toBe(200);
        expect(response.body.name).toBe(updatedName);
    });

    it('should deactivate a tenant', async () => {
        const response = await request(app)
            .put(`/tenants/${testTenantId}/deactivate`)
            .set('Authorization', `Bearer ${adminToken}`);

        expect(response.status).toBe(200);
        expect(response.body.message).toBe('Tenant deactivated');

        const filtered = await request(app)
            .get(`/tenants?id=${testTenantId}&isActive=false`)
            .set('Authorization', `Bearer ${adminToken}`);

        expect(filtered.status).toBe(200);
        expect(filtered.body).toHaveLength(1);
        expect(filtered.body[0].isActive).toBe(false);
    });

    it('should reactivate a tenant', async () => {
        const response = await request(app)
            .put(`/tenants/${testTenantId}/reactivate`)
            .set('Authorization', `Bearer ${adminToken}`);

        expect(response.status).toBe(200);
        expect(response.body.message).toBe('Tenant reactivated');

        const filtered = await request(app)
            .get(`/tenants?id=${testTenantId}&isActive=true`)
            .set('Authorization', `Bearer ${adminToken}`);

        expect(filtered.status).toBe(200);
        expect(filtered.body).toHaveLength(1);
        expect(filtered.body[0].isActive).toBe(true);
    });
});
