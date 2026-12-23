import {Queue} from 'bullmq';
import {redisConnection} from '../config/redis.config';

export const notificationQueue = new Queue('notifications', {
    connection: redisConnection
});