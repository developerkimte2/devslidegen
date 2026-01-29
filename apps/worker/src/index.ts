import 'dotenv/config';
import { Worker, Job } from 'bullmq';
import { processJob } from './worker';
import { prisma } from '@slidev/database';

const REDIS_HOST = process.env.REDIS_HOST || 'localhost';
const REDIS_PORT = parseInt(process.env.REDIS_PORT || '6379');

console.log(`Starting worker... connecting to Redis at ${REDIS_HOST}:${REDIS_PORT}`);

const worker = new Worker(
    'slidev-queue',
    async (job: Job) => {
        console.log(`Processing job ${job.id} of type ${job.name}`);
        await processJob(job);
    },
    {
        connection: {
            host: REDIS_HOST,
            port: REDIS_PORT,
        },
        concurrency: 1, // Process one job at a time to avoid heavy cpu usage
    }
);

worker.on('completed', job => {
    console.log(`Job ${job.id} completed!`);
});

worker.on('failed', (job, err) => {
    console.error(`Job ${job?.id} failed with ${err.message}`);
});
