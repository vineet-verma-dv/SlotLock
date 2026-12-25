import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../Navbar";
import StarButton from "../repo/StarButton";
import { API_URL as API, authHeaders } from "../../api";
import "../repo/repo.css";
import "./starred.css";

const formatDate = (value) => {
  if (!value) return null;
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const Starred = () => {
  const userId = localStorage.getItem("userId");
  const [repositories, setRepositories] = useState([]);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) return;

    const fetchStarred = async () => {
      try {
        const res = await fetch(`${API}/userStars/${userId}`, {
        headers: authHeaders(),
      });
        if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
        const data = await res.json();
        setRepositories(Array.isArray(data.repositories) ? data.repositories : []);
      } catch (err) {
        console.error("Error while fetching starred repositories: ", err);
        setError("Could not load your starred repositories.");
      } finally {
        setLoading(false);
      }
    };

    fetchStarred();
  }, [userId]);

  // Unstarring removes the card from this page straight away
  const handleStarChange = (repoId, nowStarred) => {
    if (!nowStarred) {
      setRepositories((prev) => prev.filter((repo) => repo._id !== repoId));
    }
  };

  let content;
  if (!userId) {
    content = (
      <div className="starred-empty">
        <h3>Sign in to see your starred repositories</h3>
        <Link to="/auth">Sign in</Link>
      </div>
    );
  } else if (loading) {
    content = <p className="starred-status">Loading starred repositories...</p>;
  } else if (error) {
    content = <p className="starred-status starred-error">{error}</p>;
  } else if (repositories.length === 0) {
    content = (
      <div className="starred-empty">
        <h3>You haven't starred any repositories yet</h3>
        <p>Star a repository from the dashboard and it will show up here.</p>
        <Link to="/">Explore repositories</Link>
      </div>
    );
  } else {
    content = (
      <div className="starred-list">
        {repositories.map((repo) => (
          <article key={repo._id} className="repo-card">
            <div className="repo-card-top">
              <h3 className="repo-card-title">
                <Link to={`/repo/${repo._id}`} className="repo-link">
                  {repo.name}
                </Link>
              </h3>
              <div className="starred-card-actions">
                <span className="repo-badge">
                  {repo.visibility === false ? "Private" : "Public"}
                </span>
                <StarButton
                  repoId={repo._id}
                  starred={true}
                  onChange={handleStarChange}
                />
              </div>
            </div>
            <p className="repo-card-desc">
              {repo.description || "No description provided."}
            </p>
            {formatDate(repo.updatedAt || repo.createdAt) && (
              <p className="repo-card-meta">
                Updated {formatDate(repo.updatedAt || repo.createdAt)}
              </p>
            )}
          </article>
        ))}
      </div>
    );
  }

  return (
    <>
      <Navbar />
      <div className="starred-page">
        <header className="starred-header">
          <h2>Starred repositories</h2>
          {userId && !loading && !error && (
            <span className="gh-count-pill">{repositories.length}</span>
          )}
        </header>
        {content}
      </div>
    </>
  );
};

export default Starred;
