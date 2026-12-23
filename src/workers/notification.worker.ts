import { Worker } from 'bullmq';
import { redisConnection } from '../config/redis.config';
import { transporter } from '../utils/transporter';
import { get } from '../models/customer.models';
import { config } from '../config/env.config';

const notificationWorker = new Worker('notifications', async (job) => {
    const customer = await get(job.data.tenantId, job.data.customerId, true);

    if (!customer[0].contactEmail) return;

 await transporter.sendMail({
        from: config.email.emailUser,
        to: customer[0].contactEmail,
        subject: 'Order creation notification',
        html: `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; color: #333;">
        <h2 style="color: #1f7a45;">Order Created Successfully</h2>
        <p>Hello,</p>
        <p>Your order has been successfully created and is now awaiting processing.</p>
        <p><strong>Order Reference:</strong> #${job.data.orderId}</p>
        <p>You can view your order using the link below:</p>
        <a href="#/" style="display: inline-block; padding: 12px 20px; background-color: #1f7a45; color: white; text-decoration: none; border-radius: 5px;">
            View Order
        </a>
        <p style="margin-top: 24px; font-size: 13px; color: #777;">
            If you did not expect this notification, please contact our support team.
        </p>
    </div>
`
    });

    return { success: true };
}, { connection: redisConnection });

notificationWorker.on('completed', (job, result) => {
    console.log(`Job ${job.id} completed:`, result);
});

notificationWorker.on('failed', (job, error) => {
    console.log(`Job ${job?.id} failed:`, error.message);
});