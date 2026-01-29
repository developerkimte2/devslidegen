import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET() {
    const projects = await prisma.project.findMany({
        orderBy: { updatedAt: 'desc' },
        include: { jobs: { orderBy: { createdAt: 'desc' }, take: 1 } }
    });
    return NextResponse.json(projects);
}

import { promises as fs } from 'fs';
import path from 'path';

export async function POST(req: NextRequest) {
    try {
        const { name, templateKey, themeKey } = await req.json();

        // Default to 'basic' if not provided
        const templateId = templateKey || 'basic';
        const themeId = themeKey || 'seriph';

        // Read template
        // In Docker, templates are mounted at /app/templates
        // Locally, they are at ./templates
        // But Next.js standalone output changes paths.
        // We mounted ./templates:/app/templates in docker-compose for web service.
        const templatePath = path.join(process.cwd(), '..', '..', 'templates', templateId, 'slides.md');
        // Wait, process.cwd() in standalone might be diff. 
        // Let's try absolute path /app/templates first if we assume Docker
        // Or robust lookup.

        let markdown = '# New Project\n\nWelcome to Slidev!';

        try {
            // Try reading from absolute mounted path first (production/docker)
            markdown = await fs.readFile(`/app/templates/${templateId}/slides.md`, 'utf-8');
        } catch (e) {
            try {
                // Fallback to local dev path (relative to apps/web)
                markdown = await fs.readFile(path.join(process.cwd(), '..', '..', 'templates', templateId, 'slides.md'), 'utf-8');
            } catch (e2) {
                console.warn(`Template ${templateId} not found, using default.`);
            }
        }

        // Inject Theme
        // If markdown has frontmatter, replace theme. If not, prepend it.
        // Simple regex replace for theme: ...
        if (markdown.match(/^theme:\s*.+$/m)) {
            markdown = markdown.replace(/^theme:\s*.+$/m, `theme: ${themeId}`);
        } else {
            // Check if it has frontmatter start
            if (markdown.startsWith('---')) {
                markdown = markdown.replace(/^---/, `---\ntheme: ${themeId}`);
            } else {
                markdown = `---\ntheme: ${themeId}\n---\n\n${markdown}`;
            }
        }

        const project = await prisma.project.create({
            data: {
                name,
                templateKey: templateId,
                formData: '{}', // We could try to parse md to form data here, but let's leave it empty and let the editor parse it on load?
                // Actually, if we leave formData empty, the editor might overwrite markdown with empty form on save if we aren't careful.
                // But the editor logic "loadProject" tries to respect what's there. 
                // Let's rely on the editor parsing markdown -> form when activeTab is form.
                markdown,
                mode: 'form'
            }
        });
        return NextResponse.json(project);
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed to create project' }, { status: 500 });
    }
}
