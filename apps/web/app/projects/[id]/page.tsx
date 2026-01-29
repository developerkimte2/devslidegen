'use client';

import { useState, useEffect, useRef, use } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useFieldArray } from 'react-hook-form';

export default function ProjectEditor({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const [project, setProject] = useState<any>(null);
    const [activeTab, setActiveTab] = useState<'form' | 'markdown' | 'theme'>('form');
    const [previewUrl, setPreviewUrl] = useState<string>('');
    const [jobStatus, setJobStatus] = useState<any>(null);
    const router = useRouter();

    const { register, handleSubmit, watch, setValue, getValues, control, reset } = useForm();




    const { fields, append, remove } = useFieldArray({
        control,
        name: "sections"
    });

    // Polling interval ref
    const pollInterval = useRef<any>(null);

    useEffect(() => {
        loadProject();
        return () => clearInterval(pollInterval.current);
    }, [id]);

    const loadProject = async () => {
        const res = await fetch(`/api/projects/${id}`);
        if (res.ok) {
            const data = await res.json();
            setProject(data);
            if (data.mode) setActiveTab(data.mode);

            // Load form data
            if (data.formData) {
                const parsed = JSON.parse(data.formData);
                if (!parsed.theme) parsed.theme = 'seriph'; // default
                if (!parsed.background) parsed.background = 'https://cover.sli.dev';

                // Ensure sections exist for useFieldArray
                if (!parsed.sections) {
                    parsed.sections = [
                        { title: 'Overview', items: 'Point 1\nPoint 2', layout: 'default', align: 'left' },
                        { title: 'Details', items: 'Detail A\nDetail B', layout: 'two-cols', align: 'left' },
                        { title: 'Summary', items: 'Conclusion', layout: 'center', align: 'center' }
                    ];
                }

                // useFieldArray doesn't automatically sync with setValue for the array itself easily in all versions without reset()
                // But let's try just setting values first. If useForm defaultValues matches, it's fine.
                // We are loading async, so we might need reset(parsed).

                // Let's use reset() to re-initialize form with loaded data for proper FieldArray sync
                reset(parsed);
            }

            // Check for running jobs
            const latestJob = data.jobs?.find((j: any) => ['queued', 'running'].includes(j.status));
            if (latestJob) {
                pollJob(latestJob.id);
            }

            // Check for preview output
            // We assume preview is at /preview/<id>/index.html if built
            // But we check if a build job succeeded recently?
            const lastBuild = data.jobs?.find((j: any) => j.type === 'build' && j.status === 'succeeded');
            if (lastBuild) {
                setPreviewUrl(`/preview/${id}/index.html`);
            }
        }
    };

    const pollJob = (jobId: string) => {
        if (pollInterval.current) clearInterval(pollInterval.current);
        setJobStatus({ id: jobId, status: 'queued' }); // initial optimistic

        pollInterval.current = setInterval(async () => {
            const res = await fetch(`/api/jobs/${jobId}`);
            if (res.ok) {
                const job = await res.json();
                setJobStatus(job);
                if (job.status === 'succeeded' || job.status === 'failed') {
                    clearInterval(pollInterval.current);
                    if (job.status === 'succeeded' && job.type === 'build') {
                        setPreviewUrl(`/preview/${id}/index.html?t=${Date.now()}`); // burst cache
                    }
                }
            }
        }, 2000);
    };

    const parseMarkdown = (md: string) => {
        try {
            const sections: any[] = [];
            // Simple split by separator ---
            // Note: Frontmatter is also inside ---
            // format:
            // ---
            // global fm
            // ---
            // content
            // ---
            // section 2
            // ---

            const parts = md.split(/^---$/m).map(p => p.trim()).filter(p => p);

            // first part is global frontmatter if md starts with ---
            let globalFm: any = {};
            let startIndex = 0;

            if (md.startsWith('---')) {
                // parts[0] is global fm
                const lines = parts[0].split('\n');
                lines.forEach(line => {
                    const [k, ...v] = line.split(':');
                    if (k && v) globalFm[k.trim()] = v.join(':').trim();
                });
                startIndex = 1;

                // Update global fields
                if (globalFm.theme) setValue('theme', globalFm.theme);
                if (globalFm.title) setValue('title', globalFm.title.replace(/^['"](.*)['"]$/, '$1')); // remove quotes
                if (globalFm.background) setValue('background', globalFm.background);
                if (globalFm.background) setValue('background', globalFm.background);

                // Theme Config
                // themeConfig:
                //   primary: '#...'
                if (parts[0].includes('themeConfig:')) {
                    // Primitive parsing for MVP
                    const primaryMatch = parts[0].match(/primary:\s*['"]?([^'"\n]+)['"]?/);
                    if (primaryMatch) setValue('themeConfig.primary', primaryMatch[1]);

                    const fontMatch = parts[0].match(/fonts:\s*['"]?([^'"\n]+)['"]?/); // simplified
                    // Actually slidev themeConfig object structure is flexible.
                }
            }

            // Remaining parts are slides
            // A slide might be:
            // # Title
            // content
            // OR
            // layout: ..
            // ---
            // # Title

            // wait, split removes the delimiter.
            // If the original text was:
            // ---
            // fm
            // ---
            // slide 1
            // ---
            // slide 2

            // parts: [fm, slide 1, slide 2]

            for (let i = startIndex; i < parts.length; i++) {
                const part = parts[i];
                const lines = part.split('\n');

                // Check if this part has local frontmatter (it shouldn't if we split by ---, but Slidev format is:
                // ---
                // layout: two-cols
                // ---
                // Content

                // Actually the separator is defining the slide boundary.
                // So specific slide properties are IN the previous block? No, typical slidev:

                // ---
                // layout: cover
                // ---
                // # Title

                // This means "Next slide has layout cover".

                // Let's adopt a simpler approach:
                // We just parse what we can.
                // If the user modified markdown heavily, we might loose structure.
                // For now, let's look for known keys in the text block.

                const section: any = { title: '', items: '', layout: 'default', align: 'left', background: '' };

                // Scan lines for frontmatter-like keys at the top
                // But standard slidev puts fm between --- matching the previous separator.
                // In our generator, we put content after the separator.

                // Let's just try to Regex commonly used patterns in the block

                const layoutMatch = part.match(/^layout:\s*(.+)$/m);
                if (layoutMatch) section.layout = layoutMatch[1].trim();

                const bgMatch = part.match(/^background:\s*(.+)$/m);
                if (bgMatch) section.background = bgMatch[1].trim();

                const classMatch = part.match(/^class:\s*(.+)$/m);
                if (classMatch) {
                    if (classMatch[1].includes('text-center')) section.align = 'center';
                    else if (classMatch[1].includes('text-right')) section.align = 'right';
                }

                const titleMatch = part.match(/^#\s+(.+)$/m);
                if (titleMatch) section.title = titleMatch[1].trim();

                // items: - item
                const listItems = part.match(/^- (.+)$/gm);
                if (listItems) {
                    section.items = listItems.map(l => l.replace(/^- /, '')).join('\n');
                }

                sections.push(section);
            }

            if (sections.length > 0) {
                // Replace sections
                setValue('sections', sections);
            }

        } catch (e) {
            console.error("Failed to parse markdown", e);
        }
    };

    const generateMarkdown = (data: any) => {
        // Simple generator
        let md = `---
theme: ${data.theme || 'seriph'}
background: ${data.background || 'https://cover.sli.dev'}
class: text-center
highlighter: shiki
transition: slide-left
title: ${data.title || 'Untitled'}
${data.themeConfig?.primary ? `themeConfig:
  primary: '${data.themeConfig.primary}'` : ''}
---

# ${data.title || 'Title'}
${data.subtitle || ''}

`;

        if (data.sections) {
            data.sections.forEach((sec: any) => {
                md += `---
layout: ${sec.layout || 'default'}
${sec.background ? `background: ${sec.background}` : ''}
${sec.align && sec.align !== 'left' ? `class: text-${sec.align}` : ''}
---

# ${sec.title || 'Section'}

`;
                if (sec.items) {
                    const lines = sec.items.split('\n');
                    lines.forEach((l: string) => {
                        if (l.trim()) md += `- ${l.trim()}\n`;
                    });
                }
                md += '\n\n'; // ensure newline
            });
        }
        return md;
    };

    const onSave = async (data: any) => {
        let markdown = project.markdown;
        let formDataToSave = data;

        if (activeTab === 'form' || activeTab === 'theme') {
            // Form/Theme -> Markdown
            markdown = generateMarkdown(data);
            setProject((p: any) => ({ ...p, markdown }));
        } else {
            // Markdown -> Form
            // First parse to update form state
            parseMarkdown(project.markdown);
            // Then get the updated values
            formDataToSave = getValues();
        }

        await fetch(`/api/projects/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: project.name,
                templateKey: project.templateKey,
                mode: activeTab,
                formData: JSON.stringify(formDataToSave),
                markdown
            })
        });

        // We don't perform full reloadProject to avoid UI flicker, just update local if needed?
        // But reloading ensures we are in sync with DB.
        // loadProject(); 
    };

    const triggerExport = async (type: 'pdf' | 'pptx' | 'build') => {
        // Auto-save first
        await handleSubmit(onSave)();

        const res = await fetch(`/api/projects/${id}/jobs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type })
        });

        if (res.ok) {
            const job = await res.json();
            pollJob(job.id);
        }
    };

    const clearQueue = async () => {
        if (!confirm('Are you sure you want to force clear all queued jobs? This will cancel any running builds.')) return;
        try {
            const res = await fetch('/api/debug/clear-queue', { method: 'POST' });
            if (res.ok) {
                const data = await res.json();
                alert(`Cleared ${data.count} jobs.`);
                window.location.reload();
            } else {
                alert('Failed to clear queue');
            }
        } catch (e) {
            console.error(e);
            alert('Error clearing queue');
        }
    };

    if (!project) return <div className="p-8">Loading...</div>;

    return (
        <div className="flex h-screen flex-col">
            <header className="bg-white border-b px-4 py-2 flex items-center justify-between">
                <div className="flex items-center space-x-4">
                    <button onClick={() => router.push('/')} className="text-gray-500 hover:text-black">
                        ← Back
                    </button>
                    <h1 className="font-bold text-lg">{project.name}</h1>
                </div>
                <div className="flex space-x-2 items-center">
                    <button
                        onClick={() => triggerExport('build')}
                        disabled={jobStatus && ['queued', 'running'].includes(jobStatus.status)}
                        className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                    >
                        🔄 Preview
                    </button>
                    <button
                        onClick={() => triggerExport('pdf')}
                        disabled={jobStatus && ['queued', 'running'].includes(jobStatus.status)}
                        className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                    >
                        Export PDF
                    </button>
                    <button
                        onClick={() => triggerExport('pptx')}
                        disabled={jobStatus && ['queued', 'running'].includes(jobStatus.status)}
                        className="px-3 py-1 bg-orange-500 text-white rounded hover:bg-orange-600 disabled:opacity-50"
                    >
                        Export PPTX
                    </button>
                    <button
                        onClick={clearQueue}
                        className="px-3 py-1 bg-red-100 text-red-600 rounded hover:bg-red-200 border border-red-200 text-xs"
                        title="Force clear stuck jobs"
                    >
                        ⚠️ Force Clear Queue
                    </button>
                </div>
            </header>

            {jobStatus && (
                <div className={`px-4 py-2 text-sm text-white ${jobStatus.status === 'failed' ? 'bg-red-500' :
                    jobStatus.status === 'succeeded' ? 'bg-green-500' : 'bg-blue-500'
                    }`}>
                    Job Status: {jobStatus.status}
                    {jobStatus.status === 'succeeded' && jobStatus.outputPath && (
                        <a
                            href={`/api/download/${jobStatus.id}`} // Need download route? Or serving static
                            className="ml-4 underline font-bold"
                            target="_blank"
                        >
                            Download Result
                        </a>
                    )}
                    {jobStatus.error && <span className="ml-2">({jobStatus.error})</span>}
                </div>
            )}

            <div className="flex-1 flex overflow-hidden">
                {/* Left Panel: Editor */}
                <div className="w-1/2 flex flex-col border-r bg-gray-50">
                    <div className="flex border-b">
                        <button
                            className={`flex-1 py-2 ${activeTab === 'form' ? 'bg-white font-bold' : ''}`}
                            onClick={() => {
                                parseMarkdown(project.markdown);
                                setActiveTab('form');
                            }}
                        >
                            Form
                        </button>
                        <button
                            className={`flex-1 py-2 ${activeTab === 'markdown' ? 'bg-white font-bold' : ''}`}
                            onClick={handleSubmit((data) => {
                                const newMd = generateMarkdown(data);
                                setProject({ ...project, markdown: newMd });
                                setActiveTab('markdown');
                            })}
                        >
                            Markdown
                        </button>
                        <button
                            className={`flex-1 py-2 ${activeTab === 'theme' ? 'bg-white font-bold' : ''}`}
                            onClick={() => {
                                parseMarkdown(project.markdown);
                                setActiveTab('theme');
                            }}
                        >
                            Theme
                        </button>
                    </div>

                    <div className="flex-1 overflow-auto p-4">
                        {activeTab === 'form' ? (
                            <form className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium">Theme</label>
                                    <select
                                        {...register('theme')}
                                        className="w-full border p-2 rounded"
                                    >
                                        <option value="seriph">Seriph (Default)</option>
                                        <option value="default">Default (White)</option>
                                        <option value="bricks">Bricks</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium">Background Image</label>
                                    <div className="flex gap-2">
                                        <input
                                            {...register('background')}
                                            placeholder="https://cover.sli.dev or /image.png"
                                            className="flex-1 border p-2 rounded"
                                        />
                                        <label className="cursor-pointer bg-white px-3 py-2 border rounded hover:bg-gray-100 text-sm flex items-center">
                                            <span>📷 Upload</span>
                                            <input
                                                type="file"
                                                className="hidden"
                                                accept="image/*"
                                                onChange={async (e) => {
                                                    const file = e.target.files?.[0];
                                                    if (!file) return;
                                                    const formData = new FormData();
                                                    formData.append('file', file);
                                                    try {
                                                        const res = await fetch(`/api/projects/${id}/upload`, { method: 'POST', body: formData });
                                                        if (res.ok) {
                                                            const asset = await res.json();
                                                            setValue('background', `/${asset.filename}`);
                                                        } else alert('Upload failed');
                                                    } catch (err) { console.error(err); alert('Error'); }
                                                    e.target.value = '';
                                                }}
                                            />
                                        </label>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium">Title</label>
                                    <input {...register('title')} className="w-full border p-2 rounded" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium">Subtitle</label>
                                    <input {...register('subtitle')} className="w-full border p-2 rounded" />
                                </div>

                                {/* Dynamic sections? Hardcode 3 for MVP */}
                                {fields.map((field, i) => (
                                    <div key={field.id} className="border p-3 rounded bg-white relative group">
                                        <div className="flex justify-between items-center mb-2">
                                            <h3 className="font-bold">Section {i + 1}</h3>
                                            <button
                                                type="button"
                                                onClick={() => remove(i)}
                                                className="text-red-500 hover:text-red-700 text-sm"
                                            >
                                                Remove 🗑
                                            </button>
                                        </div>

                                        <div className="flex flex-col gap-1 mb-2">
                                            <div className="flex justify-between text-xs text-gray-500">
                                                <span>Slide Layout</span>
                                                <span>Text Alignment</span>
                                            </div>
                                            <div className="flex gap-2">
                                                <select
                                                    {...register(`sections.${i}.layout`)}
                                                    className="border p-2 rounded text-sm flex-1"
                                                >
                                                    <option value="default">Default</option>
                                                    <option value="two-cols">Two Columns</option>
                                                    <option value="center">Center</option>
                                                    <option value="cover">Cover</option>
                                                </select>
                                                <div className="flex border rounded overflow-hidden">
                                                    {['left', 'center', 'right'].map(align => (
                                                        <button
                                                            type="button"
                                                            key={align}
                                                            onClick={() => setValue(`sections.${i}.align`, align)}
                                                            className={`p-2 hover:bg-gray-100 flex-1 ${watch(`sections.${i}.align`) === align ? 'bg-gray-200' : ''}`}
                                                            title={align}
                                                        >
                                                            {align === 'left' ? '←' : align === 'center' ? '↔' : '→'}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        <input
                                            placeholder="Section Title"
                                            {...register(`sections.${i}.title`)}
                                            className="w-full border p-2 rounded mb-2"
                                        />
                                        <textarea
                                            placeholder="Items (one per line)"
                                            {...register(`sections.${i}.items`)}
                                            className="w-full border p-2 rounded h-24 mb-2"
                                        />
                                        <div className="flex gap-2">
                                            <input
                                                {...register(`sections.${i}.background`)}
                                                placeholder="Background Image (/img.png)"
                                                className="flex-1 border p-2 rounded text-sm"
                                            />
                                            <label className="cursor-pointer bg-white px-2 py-1 border rounded hover:bg-gray-100 text-sm flex items-center justify-center min-w-[80px]">
                                                <span>📷 Upload</span>
                                                <input
                                                    type="file"
                                                    className="hidden"
                                                    accept="image/*"
                                                    onChange={async (e) => {
                                                        const file = e.target.files?.[0];
                                                        if (!file) return;
                                                        const formData = new FormData();
                                                        formData.append('file', file);
                                                        try {
                                                            const res = await fetch(`/api/projects/${id}/upload`, { method: 'POST', body: formData });
                                                            if (res.ok) {
                                                                const asset = await res.json();
                                                                setValue(`sections.${i}.background`, `/${asset.filename}`);
                                                            } else alert('Upload failed');
                                                        } catch (err) { console.error(err); alert('Error'); }
                                                        e.target.value = '';
                                                    }}
                                                />
                                            </label>
                                        </div>
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    onClick={() => append({ title: '', items: '', background: '', layout: 'default', align: 'left' })}
                                    className="w-full py-2 border-2 border-dashed border-gray-300 rounded text-gray-500 hover:border-gray-400 hover:text-gray-600"
                                >
                                    + Add New Section
                                </button>
                            </form>
                        ) : activeTab === 'markdown' ? (
                            <div className="flex flex-col h-full">
                                <div className="p-2 border-b bg-gray-50 flex justify-end">
                                    <label className="cursor-pointer bg-white px-3 py-1 border rounded hover:bg-gray-100 text-sm flex items-center">
                                        <span>📷 Insert Image</span>
                                        <input
                                            type="file"
                                            className="hidden"
                                            accept="image/*"
                                            onChange={async (e) => {
                                                const file = e.target.files?.[0];
                                                if (!file) return;

                                                const formData = new FormData();
                                                formData.append('file', file);

                                                try {
                                                    const res = await fetch(`/api/projects/${id}/upload`, {
                                                        method: 'POST',
                                                        body: formData
                                                    });
                                                    if (res.ok) {
                                                        const asset = await res.json();
                                                        // Append markdown at cursor? MVP: Append to end or simple insert
                                                        const imageMarkdown = `\n![${asset.filename}](/${asset.filename})\n`;
                                                        setProject((prev: any) => ({
                                                            ...prev,
                                                            markdown: prev.markdown + imageMarkdown
                                                        }));
                                                    } else {
                                                        alert('Upload failed');
                                                    }
                                                } catch (err) {
                                                    console.error(err);
                                                    alert('Upload error');
                                                }
                                                e.target.value = ''; // reset
                                            }}
                                        />
                                    </label>
                                </div>
                                <textarea
                                    className="w-full flex-1 p-4 font-mono text-sm resize-none outline-none"
                                    value={project.markdown}
                                    onChange={(e) => setProject({ ...project, markdown: e.target.value })}
                                />
                            </div>
                        ) : (
                            // Theme Tab
                            // Theme Tab
                            <div className="p-4 bg-white h-full overflow-auto">
                                <h2 className="text-xl font-bold mb-4">Theme Customizer</h2>
                                <p className="text-sm text-gray-500 mb-6">Customize the look and feel of your slides.</p>

                                <div className="space-y-6">
                                    <div>
                                        <label className="block text-sm font-medium mb-2">Primary Color</label>
                                        <div className="flex items-center gap-4">
                                            <input
                                                type="color"
                                                {...register('themeConfig.primary')}
                                                className="w-12 h-12 p-1 border rounded cursor-pointer"
                                            />
                                            <span className="text-gray-600 font-mono">
                                                {watch('themeConfig.primary') || 'Default'}
                                            </span>
                                        </div>
                                        <p className="text-xs text-gray-400 mt-1">Sets the accent color for headings, links, etc.</p>
                                    </div>

                                    <div className="border-t pt-4">
                                        <label className="block text-sm font-medium mb-2">Global Font (Web Fonts)</label>
                                        <p className="text-xs text-red-400 mb-2">Note: Slidev requires fonts to be installed or configured in setup. Currently limited support in this GUI.</p>
                                        <select disabled className="w-full border p-2 rounded bg-gray-100 text-gray-400">
                                            <option>Roboto (Default)</option>
                                            <option>Inter</option>
                                            <option>Fira Code</option>
                                        </select>
                                    </div>

                                    {/* Just re-expose Theme and Background here for convenience */}
                                    <div className="border-t pt-4">
                                        <label className="block text-sm font-medium mb-2">Base Theme</label>
                                        <select
                                            {...register('theme')}
                                            className="w-full border p-2 rounded"
                                        >
                                            <option value="seriph">Seriph (Elegant)</option>
                                            <option value="default">Default (Standard)</option>
                                            <option value="bricks">Bricks (Retro)</option>
                                            <option value="apple-basic">Apple Basic (Clean)</option>
                                        </select>
                                    </div>

                                </div>
                            </div>
                        )}
                    </div>
                    <div className="p-4 border-t bg-white">
                        <button
                            onClick={async () => {
                                await handleSubmit(onSave)();
                                triggerExport('build');
                            }}
                            className="w-full py-2 bg-black text-white rounded hover:bg-gray-800"
                        >
                            Save & Update Preview
                        </button>
                    </div>
                </div>

                {/* Right Panel: Preview */}
                <div className="w-1/2 bg-gray-100 flex flex-col">
                    <div className="flex-1 relative">
                        {previewUrl ? (
                            <iframe
                                src={previewUrl}
                                className="w-full h-full border-0"
                                title="Preview"
                            />
                        ) : (
                            <div className="flex items-center justify-center h-full text-gray-400">
                                No preview available.
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
