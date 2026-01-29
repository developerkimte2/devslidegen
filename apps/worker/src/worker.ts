import { Job } from 'bullmq';
import { prisma } from '@slidev/database';
import fs from 'fs-extra';
import path from 'path';
import { exec } from 'child_process';
import util from 'util';

const execAsync = util.promisify(exec);

export async function processJob(job: Job) {
    const { id, type, projectId } = job.data;
    console.log(`[Worker] Started job ${id} (${type}) for project ${projectId}`);

    try {
        // Update status to running
        await prisma.job.update({
            where: { id },
            data: { status: 'running', startedAt: new Date() }
        });

        const project = await prisma.project.findUnique({
            where: { id: projectId },
            include: { assets: true }
        });

        if (!project) throw new Error(`Project ${projectId} not found`);

        // Setup temp directory
        // In Docker, process.cwd() is /app/apps/worker
        // We want to work in a temp dir.
        const tempDir = path.resolve(process.cwd(), 'temp_builds', id);
        await fs.ensureDir(tempDir);

        // 1. Copy template
        // Templates are in /app/templates (mapped via volume or copied in Dockerfile)
        // Relative to apps/worker: ../../templates
        const templateKey = project.templateKey || 'basic';
        const templatesDir = path.resolve(process.cwd(), '../../templates');
        const specificTemplateDir = path.join(templatesDir, templateKey);
        const defaultTemplateDir = path.join(templatesDir, 'basic');

        if (await fs.pathExists(specificTemplateDir)) {
            await fs.copy(specificTemplateDir, tempDir);
        } else {
            console.warn(`Template ${templateKey} not found, falling back to basic`);
            await fs.copy(defaultTemplateDir, tempDir);
        }

        // 2. Write slides.md
        // Slidev expects 'slides.md' or 'deck.md'. 
        await fs.writeFile(path.join(tempDir, 'slides.md'), project.markdown || '# Empty');

        // 3. Copy assets
        // Assets are stored in /app/data/projects/<projectId>/<filename>
        const storageDir = path.resolve(process.cwd(), '../../data/projects', projectId);
        const publicAssetsDir = path.join(tempDir, 'public'); // assets in public/ are served at /
        await fs.ensureDir(publicAssetsDir);

        if (await fs.pathExists(storageDir)) {
            // We copy all assets for simplicity
            await fs.copy(storageDir, publicAssetsDir);
        }

        // 4. Run Slidev Command
        // We need to use the local node_modules binary: npx slidev
        // But since we are inside apps/worker, we can use 'npm exec slidev --'

        if (type === 'pdf' || type === 'pptx') {
            const exportsDir = path.resolve(process.cwd(), '../../data/exports');
            await fs.ensureDir(exportsDir);

            // Output filename: <jobId>
            // Command: slidev export slides.md --output <path> --format <type>
            // Note: slidev export output path logic appends extension. 
            // We will output to temp first then move? Or direct.

            const outputBase = path.join(exportsDir, id);

            console.log(`[Worker] Running export...`);
            // --no-open to avoid trying to open browser
            const entryFile = path.join(tempDir, 'slides.md');
            const slidevBin = '/app/node_modules/.bin/slidev';
            const cmd = `"${slidevBin}" export "${entryFile}" --output "${outputBase}" --format ${type} --timeout 120000`;
            await execAsync(cmd, { cwd: tempDir });

            // Verify output exists
            // Slidev appends .pdf or .pptx
            const expectedFile = `${outputBase}.${type}`;
            if (!await fs.pathExists(expectedFile)) {
                throw new Error(`Export failed, output file not found: ${expectedFile}`);
            }

            await prisma.job.update({
                where: { id },
                data: {
                    status: 'succeeded',
                    finishedAt: new Date(),
                    outputPath: `${id}.${type}`
                }
            });

        } else if (type === 'build') {
            // Build for preview
            // Output to /app/data/previews/<projectId>
            const previewDir = path.resolve(process.cwd(), '../../data/previews', projectId);
            await fs.emptyDir(previewDir);

            console.log(`[Worker] Running build...`);
            // Base base is important for serving under a subpath if we use one.
            // But if we serve via iframe and a dedicated route, maybe we need base?
            // Let's assume we serve at /preview/<projectId>/
            // path.join(tempDir, 'slides.md')
            const entryFile = path.join(tempDir, 'slides.md');
            // Use absolute path to slidev binary in Docker
            const slidevBin = '/app/node_modules/.bin/slidev';
            const cmd = `"${slidevBin}" build "${entryFile}" --out "${previewDir}" --base "/preview/${projectId}/"`;
            await execAsync(cmd, { cwd: tempDir });

            await prisma.job.update({
                where: { id },
                data: {
                    status: 'succeeded',
                    finishedAt: new Date(),
                    outputPath: `/preview/${projectId}/index.html`
                }
            });
        }

        // Cleanup temp
        await fs.remove(tempDir);
    } catch (error: any) {
        console.error(`[Worker] Job ${id} failed:`, error);
        await prisma.job.update({
            where: { id },
            data: {
                status: 'failed',
                error: error.message || 'Unknown error',
                finishedAt: new Date()
            }
        });
        // Keep tempDir for debugging
    } finally {
        // 
    }
}
