
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs-extra';
import path from 'path';
import prisma from '@/lib/prisma';

export async function GET(req: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
    const { jobId } = await params;
    const job = await prisma.job.findUnique({
        where: { id: jobId }
    });

    if (!job || !job.outputPath) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    // outputPath is just filename for PDF/PPTX e.g. "jobId.pdf"
    // It resides in data/exports
    // outputPath is just filename for PDF/PPTX e.g. "jobId.pdf"
    // It resides in data/exports
    const exportsDir = '/app/data/exports';
    const filePath = path.join(exportsDir, job.outputPath);

    if (!await fs.pathExists(filePath)) {
        return NextResponse.json({ error: 'File missing' }, { status: 404 });
    }

    const fileBuffer = await fs.readFile(filePath);

    return new NextResponse(fileBuffer, {
        headers: {
            'Content-Disposition': `attachment; filename = "${job.type}-${job.projectId}.${job.type}"`,
            'Content-Type': job.type === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        }
    });
}
