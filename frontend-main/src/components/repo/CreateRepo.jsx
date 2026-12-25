import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import Navbar from "../Navbar";
import { API_URL, authHeaders } from "../../api";
import "./repo.css";

const CreateRepo = () => {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState(true);
  const [initialContent, setInitialContent] = useState("");
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleFileSelect = (e) => {
    const picked = Array.from(e.target.files || []);
    setSelectedFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}-${f.size}`));
      return [...prev, ...picked.filter((f) => !seen.has(`${f.name}-${f.size}`))];
    });
    e.target.value = "";
  };

  const removeSelectedFile = (index) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const readFileAsText = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve({
          name: file.name,
          content: String(reader.result || ""),
          size: file.size,
          mimeType: file.type || "text/plain",
        });
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
      reader.readAsText(file);
    });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const userId = localStorage.getItem("userId");
    if (!userId) {
      navigate("/auth");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`${API_URL}/repo/create`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          owner: userId,
          name: name.trim(),
          description: description.trim(),
          visibility,
          content: initialContent.trim() ? [initialContent.trim()] : [],
          issues: [],
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not create repository.");
      }

      if (selectedFiles.length > 0) {
        try {
          const filesPayload = await Promise.all(selectedFiles.map(readFileAsText));
          const uploadRes = await fetch(
            `${API_URL}/repo/${data.repositoryID}/files`,
            {
              method: "POST",
              headers: authHeaders({ "Content-Type": "application/json" }),
              body: JSON.stringify({ files: filesPayload }),
            }
          );
          if (!uploadRes.ok) throw new Error("Upload failed");
        } catch (uploadErr) {
          console.error("Initial file upload error:", uploadErr);
          alert(
            "Repository was created, but the files could not be uploaded. You can upload them from the repository page."
          );
        }
      }

      navigate(`/repo/${data.repositoryID}`);
    } catch (err) {
      console.error("Create repo error:", err);
      setError(err.message || "Could not create repository.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="create-repo-page">
        <header className="create-repo-header">
          <h2>Create a new repository</h2>
          <p>
            A repository contains your project files, notes, and version
            history.
          </p>
        </header>

        <form className="create-repo-form" onSubmit={handleSubmit}>
          {error && <p className="repo-form-error">{error}</p>}

          <div className="repo-form-field">
            <label htmlFor="repo-name">
              Repository name <span className="req">*</span>
            </label>
            <input
              id="repo-name"
              type="text"
              required
              placeholder="e.g. slotlock-core"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="repo-form-field">
            <label htmlFor="repo-desc">Description (optional)</label>
            <input
              id="repo-desc"
              type="text"
              placeholder="Short description of this repository"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="repo-form-field">
            <label>Visibility</label>
            <div className="visibility-options">
              <label
                className={`visibility-card${visibility ? " is-selected" : ""}`}
              >
                <input
                  type="radio"
                  name="visibility"
                  checked={visibility === true}
                  onChange={() => setVisibility(true)}
                />
                <div>
                  <strong>Public</strong>
                  <span>Anyone on SlotLock can see this repository.</span>
                </div>
              </label>

              <label
                className={`visibility-card${!visibility ? " is-selected" : ""}`}
              >
                <input
                  type="radio"
                  name="visibility"
                  checked={visibility === false}
                  onChange={() => setVisibility(false)}
                />
                <div>
                  <strong>Private</strong>
                  <span>Only you can view and manage this repository.</span>
                </div>
              </label>
            </div>
          </div>

          <div className="repo-form-field">
            <label htmlFor="repo-content">Initial README / note (optional)</label>
            <textarea
              id="repo-content"
              rows={4}
              placeholder="# Project overview..."
              value={initialContent}
              onChange={(e) => setInitialContent(e.target.value)}
            />
          </div>

          <div className="repo-form-field">
            <label>Upload files (optional)</label>
            <div className="create-files-picker">
              <label className="gh-nav-btn upload-label">
                + Add files
                <input
                  type="file"
                  multiple
                  onChange={handleFileSelect}
                  style={{ display: "none" }}
                />
              </label>
              <span className="file-meta">
                Text and code files work best (stored as text, up to ~10 MB total).
              </span>
            </div>

            {selectedFiles.length > 0 && (
              <ul className="file-list">
                {selectedFiles.map((file, index) => (
                  <li key={`${file.name}-${file.size}`} className="file-row">
                    <div className="file-row-top">
                      <div>
                        <strong className="file-name">{file.name}</strong>
                        <span className="file-meta">
                          {(file.size / 1024).toFixed(1)} KB
                        </span>
                      </div>
                      <button
                        type="button"
                        className="repo-danger-btn"
                        onClick={() => removeSelectedFile(index)}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="create-repo-actions">
            <Link to="/" className="gh-nav-btn">
              Cancel
            </Link>
            <button
              type="submit"
              className="repo-primary-btn"
              disabled={submitting || !name.trim()}
            >
              {submitting ? "Creating..." : "Create repository"}
            </button>
          </div>
        </form>
      </main>
    </>
  );
};

export default CreateRepo;
