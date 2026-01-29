'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function Home() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    fetch('/api/projects')
      .then(res => res.json())
      .then(data => {
        setProjects(data);
        setLoading(false);
      });
  }, []);

  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [template, setTemplate] = useState('basic');
  const [theme, setTheme] = useState('seriph');

  const handleCreate = async () => {
    if (!name) return;
    setLoading(true); // reusing loading state for submission or separate? separate better but MVP reuse ok for page reload

    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, templateKey: template, themeKey: theme })
    });

    if (res.ok) {
      const project = await res.json();
      router.push(`/projects/${project.id}`);
    } else {
      alert('Failed to create project');
      setLoading(false);
    }
  };



  const deleteProject = async (id: string) => {
    if (!confirm('Are you sure?')) return;
    await fetch(`/api/projects/${id}`, { method: 'DELETE' });
    setProjects(projects.filter((p: any) => p.id !== id));
  };

  return (
    <main className="min-h-screen p-8 bg-gray-50">
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold">Slidev Local Generator</h1>
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            New Project
          </button>
        </div>

        {/* Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-lg w-full max-w-md">
              <h2 className="text-xl font-bold mb-4">Create New Project</h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Project Name</label>
                  <input
                    className="w-full border p-2 rounded"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="My Awesome Presentation"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Template</label>
                  <div className="grid grid-cols-2 gap-2">
                    {['basic', 'creative', 'developer', 'image-text'].map(t => (
                      <button
                        key={t}
                        onClick={() => setTemplate(t)}
                        className={`p-2 border rounded text-sm capitalize ${template === t ? 'border-blue-500 bg-blue-50' : 'hover:bg-gray-50'}`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Theme</label>
                  <select
                    className="w-full border p-2 rounded"
                    value={theme}
                    onChange={e => setTheme(e.target.value)}
                  >
                    <option value="seriph">Seriph (Elegant)</option>
                    <option value="default">Default (Standard)</option>
                    <option value="bricks">Bricks (Retro)</option>
                    <option value="apple-basic">Apple Basic (Clean)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 mt-6">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-gray-500 hover:text-gray-700"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreate}
                  disabled={!name}
                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                >
                  Create
                </button>
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div>Loading...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((p: any) => (
              <div key={p.id} className="bg-white p-6 rounded-lg shadow hover:shadow-md transition">
                <h2 className="text-xl font-semibold mb-2">{p.name}</h2>
                <div className="text-sm text-gray-500 mb-4">
                  Updated: {new Date(p.updatedAt).toLocaleString()}
                </div>
                <div className="flex space-x-2">
                  <Link
                    href={`/projects/${p.id}`}
                    className="flex-1 text-center py-2 border border-gray-300 rounded hover:bg-gray-100"
                  >
                    Edit
                  </Link>
                  <button
                    onClick={() => deleteProject(p.id)}
                    className="text-red-500 px-3 hover:bg-red-50 rounded"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}

            {projects.length === 0 && (
              <div className="col-span-full text-center py-12 text-gray-500">
                No projects yet. Create one to get started.
              </div>
            )}
          </div>
        )}
      </div>
    </main >
  );
}
