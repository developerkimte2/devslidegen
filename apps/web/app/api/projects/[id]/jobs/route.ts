import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { jobQueue } from '@/lib/queue';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const { type } = await req.json(); // "build" | "pdf" | "pptx"

        // Create job record
        const job = await prisma.job.create({
            data: {
                projectId: id,
                type,
                status: 'queued'
            }
        });

        // Add to BullMQ
        await jobQueue.add(type, {
            id: job.id,
            type,
            projectId: id
        });

        return NextResponse.json(job);
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed to submit job' }, { status: 500 });
    }
}
