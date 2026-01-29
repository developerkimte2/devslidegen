
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs-extra';
import path from 'path';
import prisma from '@/lib/prisma';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) { // params from [id]/upload or ... wait, folder is projects/[id]/upload
    // But Next.js App Router dynamic params are passed in the second argument context.
    // Folder structure: app/api/projects/[id]/upload/route.ts
    // So params is { id: string }
    try {
        const { id } = await params;
        const formData = await req.formData();
        const file = formData.get('file') as File;

        if (!file) {
            return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
        }

        const projectId = id;
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

        // Save to locally mounted volume
        // In Docker: /app/data/projects/<projectId>
        // Relative to Web App: ../../data/projects
        const uploadDir = path.resolve(process.cwd(), '../../data/projects', projectId);
        await fs.ensureDir(uploadDir);

        const safeFilename = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const filePath = path.join(uploadDir, safeFilename);

        await fs.writeFile(filePath, buffer);

        // Create Asset record
        const asset = await prisma.asset.create({
            data: {
                projectId,
                filename: safeFilename,
                path: safeFilename,
                mimeType: file.type
            }
        });

        return NextResponse.json(asset);
    } catch (error) {
        console.error('Upload error:', error);
        return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
    }
}
