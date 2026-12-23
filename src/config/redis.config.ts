import Redis from 'ioredis';
import { config } from './env.config';

export const redisConnection = new Redis({
    host: config.redis.redisHost || 'localhost',
    port: config.redis.redisPort || 6379,
    maxRetriesPerRequest: null
});