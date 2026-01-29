import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import mime from 'mime';

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ projectId: string; path: string[] }> }
) {
    const { projectId, path: pathParts } = await params;

    // Construct file path: /app/data/previews/<projectId>/<path>
    // Note: Docker volume is at /app/data/previews
    // Next.js app is at /app/apps/web/.next/standalone -> process.cwd() is /app/apps/web/.next/standalone ? 
    // No, standard Workdir is /app.
    // Let's assume /app/data/previews is absolute.

    const filePath = path.resolve('/app/data/previews', projectId, ...pathParts);

    // Security check: prevent directory traversal
    if (!filePath.startsWith(path.resolve('/app/data/previews'))) {
        return new NextResponse('Forbidden', { status: 403 });
    }

    if (!fs.existsSync(filePath)) {
        // Try adding index.html if it's a directory or root
        const indexPath = path.join(filePath, 'index.html');
        if (fs.existsSync(indexPath)) {
            const fileBuffer = fs.readFileSync(indexPath);
            const type = mime.getType(indexPath) || 'text/html';
            return new NextResponse(fileBuffer, {
                headers: { 'Content-Type': type }
            });
        }
        return new NextResponse('Not Found', { status: 404 });
    }

    // Serve file
    const fileBuffer = fs.readFileSync(filePath);
    const type = mime.getType(filePath) || 'application/octet-stream';

    return new NextResponse(fileBuffer, {
        headers: {
            'Content-Type': type,
            'Cache-Control': 'public, max-age=0, must-revalidate' // Disable caching for now
        }
    });
}
