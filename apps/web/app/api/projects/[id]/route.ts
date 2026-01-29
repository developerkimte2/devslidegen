import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const project = await prisma.project.findUnique({
        where: { id },
        include: {
            assets: true,
            jobs: { orderBy: { createdAt: 'desc' }, take: 5 }
        }
    });
    if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(project);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const data = await req.json();
        const project = await prisma.project.update({
            where: { id },
            data: {
                name: data.name,
                markdown: data.markdown,
                formData: data.formData, // stringified json
                mode: data.mode,
                updatedAt: new Date()
            }
        });
        // Trigger auto-save or something? No, user explicitly saves.
        return NextResponse.json(project);
    } catch (error) {
        return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    await prisma.project.delete({ where: { id } });
    return NextResponse.json({ success: true });
}
