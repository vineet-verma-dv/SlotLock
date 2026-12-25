import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { API_URL as API, authHeaders } from "../api";
import "./commandPalette.css";

const STATIC_ACTIONS = [
  { id: "dash", label: "Go to Dashboard", hint: "Page", path: "/" },
  { id: "create", label: "Create a New Repository", hint: "Action", path: "/create" },
  { id: "profile", label: "Go to Profile", hint: "Page", path: "/profile" },
  { id: "stars", label: "Go to Starred Repositories", hint: "Page", path: "/stars" },
];

const CommandPalette = ({ open, onClose }) => {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [query, setQuery] = useState("");
  const [repos, setRepos] = useState([]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setTimeout(() => inputRef.current?.focus(), 0);

    fetch(`${API}/repo/all`, { headers: authHeaders() })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setRepos(Array.isArray(data) ? data : []))
      .catch(() => setRepos([]));
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape" && open) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filteredActions = STATIC_ACTIONS.filter((a) =>
    a.label.toLowerCase().includes(q)
  );
  const filteredRepos = repos
    .filter(
      (r) =>
        r.name?.toLowerCase().includes(q) ||
        r.description?.toLowerCase().includes(q)
    )
    .slice(0, 6);

  const go = (path) => {
    onClose();
    navigate(path);
  };

  return (
    <div className="cmd-backdrop" onClick={onClose}>
      <div className="cmd-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-wrap">
          <input
            ref={inputRef}
            type="text"
            className="cmd-input"
            placeholder="Jump to a repository or action..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <kbd className="cmd-kbd">ESC</kbd>
        </div>

        <div className="cmd-results">
          {filteredActions.length > 0 && (
            <div className="cmd-group">
              <div className="cmd-group-title">Quick Navigation</div>
              {filteredActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  className="cmd-item"
                  onClick={() => go(action.path)}
                >
                  <span>{action.label}</span>
                  <span className="cmd-hint">{action.hint}</span>
                </button>
              ))}
            </div>
          )}

          {filteredRepos.length > 0 && (
            <div className="cmd-group">
              <div className="cmd-group-title">Repositories</div>
              {filteredRepos.map((repo) => (
                <button
                  key={repo._id}
                  type="button"
                  className="cmd-item"
                  onClick={() => go(`/repo/${repo._id}`)}
                >
                  <span>{repo.name}</span>
                  <span className="cmd-hint">
                    {repo.visibility === false ? "Private" : "Public"}
                  </span>
                </button>
              ))}
            </div>
          )}

          {filteredActions.length === 0 && filteredRepos.length === 0 && (
            <p className="cmd-empty">No matches for &ldquo;{query}&rdquo;.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
