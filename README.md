# Slidev Local Generator

A local repository for creating, editing, and exporting Slidev presentations (PDF/PPTX) using a GUI.
Everything runs locally via Docker Compose.

## Features
- **Project Structure**: Based on a Monorepo (Next.js Web App + Node.js Worker + Shared Database).
- **Templates**: Choose from pre-defined templates (Basic, Image+Text).
- **Live Preview**: See changes instantly via manual refresh or auto-update on save.
- **Theme Customizer**: Visual editor for changing primary colors, fonts, and themes (Bricks, Apple Basic, etc.).
- **Export**: Generate PDF and PPTX files using Playwright (with Japanese font support).
- **Local Only**: No cloud dependencies. All data stored in `./data`.

## Prerequisites
- **Docker Desktop** (Windows/Mac/Linux)
- **Node.js** (Optional, only for local development)

## Quick Start (Review Mode)

1.  **Clone/Download** this repository.
2.  **Start Services**:
    ```bash
    docker compose up -d --build
    ```
3.  **Access UI**:
    Open [http://localhost:3000](http://localhost:3000) in your browser.

## Workflow

1.  **Create Project**: Click "New Project", give it a name.
2.  **Edit**:
    - **Form Mode**: Enter title, sections, etc. (Simple)
    - **Markdown Mode**: Edit `deck.md` directly. (Advanced)
    - **Theme Mode**: Customize colors, background, and fonts visually.
3.  **Preview**: Click **Refresh Preview** to generate a static build. Wait for "Succeeded" status.
4.  **Export**: Click **Export PDF** or **Export PPTX**. Wait for "Succeeded" status.
5.  **Download**: Click "Download Result" to save the file.

## Troubleshooting

### Japanese Fonts / Tofu
The worker container includes `fonts-noto-cjk` to ensure Japanese characters render correctly in PDFs. If you see squares, ensure the worker rebuilt successfully:
```bash
docker compose build --no-cache worker
docker compose up -d
```

### Export Timeout
Exports are capped at 120 seconds. If your presentation is huge, it might fail. Check `docker compose logs worker`.

### Permission Issues
Ensure the `./data` directory is writable by your user. Docker mounts volumes here.

## Development

If you want to run without Docker (not recommended for full features):
1.  `npm install`
2.  `npx prisma generate` (in packages/database)
3.  `npm run dev` (in apps/web)
4.  `npm run dev` (in apps/worker) - Requires Redis running locally.

## Deployment
For instructions on deploying to a VPS (Ubuntu) or configuring for production, please see [DEPLOYMENT.md](./DEPLOYMENT.md).

## Project Structure
- `apps/web`: Next.js App Router (UI + API)
- `apps/worker`: BullMQ Worker (Runs Slidev CLI)
- `packages/database`: Prisma Schema & Client
- `templates`: Slidev templates
- `data`: Persistent storage (DB, Projects, Exports)

## License
MIT
