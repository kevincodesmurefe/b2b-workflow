
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import app from '../src/app';
import { pool } from '../src/db/pool';
import { config } from '../src/config/env.config';

describe('Authentication integration tests', () => {
    let tenantId = 0;
    const password = 'TestPassword123!';
    const adminEmail = `admin-${crypto.randomUUID()}@example.com`;
    const deliveryEmail = `delivery-${crypto.randomUUID()}@example.com`;

    beforeAll(async () => {
       
        if (config.nodeEnv !== 'test' || config.db.dbName !== 'b2b_workflow_test') {
            throw new Error('Tests must use the b2b_workflow_test database');
        }

        const tenant = await pool.query(
            `INSERT INTO tenants (name) VALUES ($1) RETURNING id`,
            ['Auth Test Tenant']
        );

        tenantId = Number(tenant.rows[0].id);

        const passwordHash = await bcrypt.hash(password, config.saltRounds);

        await pool.query(
            `INSERT INTO users (tenant_id, email, password_hash, role)
             VALUES ($1, $2, $3, $4), ($1, $5, $3, $6)`,
            [tenantId, adminEmail, passwordHash, 'business_admin', deliveryEmail, 'delivery_agent']
        );
    });

    afterAll(async () => {
        if (tenantId) {
            await pool.query(`DELETE FROM tenants WHERE id = $1`, [tenantId]);
        }
        await pool.end();
    });

    const login = async (email = adminEmail) => {
        const response = await request(app)
            .post('/auth/login')
            .send({ email, password });

        expect(response.status).toBe(200);
        return response.body as { accessToken: string; refreshToken: string };
    };

    it('should reject login when required fields are missing', async () => {
        const response = await request(app)
            .post('/auth/login')
            .send({ email: adminEmail });

        expect(response.status).toBe(400);
        expect(response.body.message).toBe('email and password are required');
    });

    it('should reject incorrect credentials', async () => {
        const response = await request(app)
            .post('/auth/login')
            .send({ email: adminEmail, password: 'WrongPassword123!' });

        expect(response.status).toBe(400);
        expect(response.body.error).toBe('Invalid credentials');
    });

    it('should login successfully and return both tokens', async () => {
        const response = await request(app)
            .post('/auth/login')
            .send({ email: adminEmail, password });

        expect(response.status).toBe(200);
        expect(response.body.accessToken).toBeDefined();
        expect(response.body.refreshToken).toBeDefined();
        expect(response.body.user.email).toBe(adminEmail);
    });

    it('should reject protected routes without a token', async () => {
        const response = await request(app).get('/customers');

        expect(response.status).toBe(401);
        expect(response.body.message).toBe('Token is required');
    });

    it('should reject an invalid access token', async () => {
        const response = await request(app)
            .get('/customers')
            .set('Authorization', 'Bearer invalid-token');

        expect(response.status).toBe(401);
        expect(response.body.message).toBe('Invalid token');
    });

    it('should allow an authenticated admin to access customers', async () => {
        const tokens = await login();

        const response = await request(app)
            .get('/customers')
            .set('Authorization', `Bearer ${tokens.accessToken}`);

        expect(response.status).toBe(200);
    });

    it('should reject users without the required role', async () => {
        const tokens = await login(deliveryEmail);

        const response = await request(app)
            .get('/customers')
            .set('Authorization', `Bearer ${tokens.accessToken}`);

        expect(response.status).toBe(403);
        expect(response.body.message).toBe('Forbidden');
    });

    it('should rotate refresh tokens and invalidate the old access token', async () => {
        const tokens = await login();

        const response = await request(app)
            .put('/auth/refresh')
            .send({ refreshToken: tokens.refreshToken });

        expect(response.status).toBe(200);
        expect(response.body.accessToken).toBeDefined();
        expect(response.body.refreshToken).not.toBe(tokens.refreshToken);

        const oldTokenResponse = await request(app)
            .get('/customers')
            .set('Authorization', `Bearer ${tokens.accessToken}`);

        expect(oldTokenResponse.status).toBe(401);

        const newTokenResponse = await request(app)
            .get('/customers')
            .set('Authorization', `Bearer ${response.body.accessToken}`);

        expect(newTokenResponse.status).toBe(200);
    });

    it('should revoke the current session on logout', async () => {
        const tokens = await login();

        const logoutResponse = await request(app)
            .put('/auth/logout')
            .set('Authorization', `Bearer ${tokens.accessToken}`)
            .send({ refreshToken: tokens.refreshToken });

        expect(logoutResponse.status).toBe(200);

        const protectedResponse = await request(app)
            .get('/customers')
            .set('Authorization', `Bearer ${tokens.accessToken}`);

        expect(protectedResponse.status).toBe(401);
    });

    it('should revoke all sessions on logout-all', async () => {
        const tokens = await login();

        const response = await request(app)
            .put('/auth/logout-all')
            .set('Authorization', `Bearer ${tokens.accessToken}`);

        expect(response.status).toBe(200);

        const protectedResponse = await request(app)
            .get('/customers')
            .set('Authorization', `Bearer ${tokens.accessToken}`);

        expect(protectedResponse.status).toBe(401);
    });
});
