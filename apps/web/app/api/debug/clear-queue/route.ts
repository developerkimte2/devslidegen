import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { jobQueue } from '@/lib/queue';

export const dynamic = 'force-dynamic';

export async function POST() {
    try {
        // 1. Update database
        const { count } = await prisma.job.updateMany({
            where: {
                status: {
                    in: ['queued', 'running']
                }
            },
            data: {
                status: 'failed',
                error: 'Manually cleared by user',
                finishedAt: new Date()
            }
        });

        // 2. Try to obliterate Redis queue just in case
        // We can't easily remove specific jobs without IDs, but we can drain?
        // Or just trust that the worker will fail them if it picks them up (but they are already failed in DB)
        // Actually, if we fail them in DB, the worker might process them and succeed -> update again.
        // But for "stuck" jobs, the worker is likely not picking them up.
        // Let's try to clean the queue.
        try {
            await jobQueue.obliterate({ force: true });
        } catch (e) {
            console.error('Failed to obliterate queue:', e);
        }

        return NextResponse.json({ success: true, count });
    } catch (error) {
        console.error('Clear queue error:', error);
        return NextResponse.json({ error: 'Failed to clear queue' }, { status: 500 });
    }
}
