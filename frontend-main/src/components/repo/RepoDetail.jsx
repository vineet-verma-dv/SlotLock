import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import Navbar from "../Navbar";
import StarButton from "./StarButton";
import { API_URL as API, authHeaders } from "../../api";
import "./repo.css";

// Surfaces the API's message, e.g. who holds the slot when a change is locked
async function errorFrom(res, fallback) {
  const data = await res.json().catch(() => ({}));
  return new Error(data.error || fallback);
}

const RepoDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const userId = localStorage.getItem("userId");

  const [repo, setRepo] = useState(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [starred, setStarred] = useState(false);

  // Content update
  const [newContent, setNewContent] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [saving, setSaving] = useState(false);

  // SlotLock booking
  const [slotLabel, setSlotLabel] = useState("");
  const [slotPurpose, setSlotPurpose] = useState("Deploy Window");
  const [slotDuration, setSlotDuration] = useState(30);
  const [lockingSlot, setLockingSlot] = useState(false);
  const [slotNote, setSlotNote] = useState("");
  const [decidingId, setDecidingId] = useState(null);

  // Issues Kanban
  const [issues, setIssues] = useState([]);
  const [issueTitle, setIssueTitle] = useState("");
  const [issueDesc, setIssueDesc] = useState("");
  const [creatingIssue, setCreatingIssue] = useState(false);

  // File uploads
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [previewFileId, setPreviewFileId] = useState(null);

  // Creator profile + Connect status (for third-party viewers)
  const [creatorInfo, setCreatorInfo] = useState(null);
  const [connectStatus, setConnectStatus] = useState("none");
  const [connectBusy, setConnectBusy] = useState(false);

  // Version Control (Commits)
  const [commitMsg, setCommitMsg] = useState("");
  const [commitBranch, setCommitBranch] = useState("main");
  const [committing, setCommitting] = useState(false);
  const [revertingId, setRevertingId] = useState(null);

  // Forks & Pull Requests
  const [forking, setForking] = useState(false);
  const [prTitle, setPrTitle] = useState("");
  const [prBranch, setPrBranch] = useState("feature");
  const [prDesc, setPrDesc] = useState("");
  const [creatingPr, setCreatingPr] = useState(false);
  const [decidingPrId, setDecidingPrId] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError("");
      try {
        const [repoRes, issuesRes] = await Promise.all([
          fetch(`${API}/repo/${id}`, { headers: authHeaders() }),
          fetch(`${API}/issue/all/${id}`, { headers: authHeaders() }),
        ]);

        if (repoRes.status === 404) {
          setError("This repository doesn't exist or is private.");
          return;
        }
        if (!repoRes.ok) {
          throw new Error(`Failed to load repository (${repoRes.status})`);
        }
        const data = await repoRes.json();
        const found = Array.isArray(data) ? data[0] : data;
        if (!found) {
          setError("Repository not found.");
          return;
        }
        setRepo(found);
        setEditDesc(found.description || "");

        if (issuesRes.ok) {
          const issuesData = await issuesRes.json();
          setIssues(Array.isArray(issuesData) ? issuesData : []);
        }

        if (userId) {
          const profRes = await fetch(`${API}/userProfile/${userId}`);
          if (profRes.ok) {
            const prof = await profRes.json();
            const stars = (prof.starRepos || []).map(String);
            setStarred(stars.includes(String(found._id)));
          }

          const foundOwnerId =
            typeof found.owner === "object" ? found.owner?._id : found.owner;
          if (foundOwnerId && String(foundOwnerId) !== String(userId)) {
            const socRes = await fetch(`${API}/social/status/${foundOwnerId}`, {
              headers: authHeaders(),
            });
            if (socRes.ok) {
              const soc = await socRes.json();
              setCreatorInfo(soc.user || null);
              setConnectStatus(soc.status || "none");
            }
          }
        }
      } catch (err) {
        console.error("Error loading repo:", err);
        setError("Could not load repository.");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id, userId]);

  const ownerId =
    repo && typeof repo.owner === "object" ? repo.owner?._id : repo?.owner;
  const isOwner = Boolean(
    userId && ownerId && String(ownerId) === String(userId)
  );

  const handleConnectAction = async () => {
    if (!ownerId || connectBusy) return;
    setConnectBusy(true);
    try {
      const url =
        connectStatus === "pending_received"
          ? `${API}/social/connect/${ownerId}/accept`
          : `${API}/social/connect/${ownerId}`;
      const res = await fetch(url, {
        method: "POST",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Connect action failed");
      const data = await res.json();
      setConnectStatus(data.status || "pending_sent");
      if (data.status === "connected") {
        setCreatorInfo((prev) =>
          prev
            ? { ...prev, connectionCount: (prev.connectionCount || 0) + 1 }
            : prev
        );
      }
    } catch (err) {
      console.error(err);
      alert("Could not send connect request.");
    } finally {
      setConnectBusy(false);
    }
  };

  const handleToggleVisibility = async () => {
    try {
      const res = await fetch(`${API}/repo/toggle/${id}`, {
        method: "PATCH",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed to toggle visibility");
      const data = await res.json();
      setRepo(data.repository);
    } catch (err) {
      console.error(err);
      alert("Could not toggle visibility.");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${repo.name}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`${API}/repo/delete/${id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!res.ok) throw await errorFrom(res, "Could not delete repository.");
      navigate("/");
    } catch (err) {
      console.error(err);
      alert(err.message);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!newContent.trim() && editDesc.trim() === (repo.description || "")) return;

    setSaving(true);
    try {
      const res = await fetch(`${API}/repo/update/${id}`, {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          content: newContent.trim() || undefined,
          description: editDesc.trim(),
        }),
      });
      if (!res.ok) throw await errorFrom(res, "Could not update repository.");
      const data = await res.json();
      setRepo(data.repository);
      setNewContent("");
    } catch (err) {
      console.error(err);
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleLockSlot = async (e) => {
    e.preventDefault();
    setLockingSlot(true);
    try {
      const res = await fetch(`${API}/repo/${id}/slot`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          label: slotLabel.trim() || slotPurpose,
          purpose: slotPurpose,
          durationMinutes: Number(slotDuration),
        }),
      });
      if (!res.ok) throw await errorFrom(res, "Could not lock slot.");
      const data = await res.json();
      setRepo(data.repository);
      setSlotLabel("");
    } catch (err) {
      console.error(err);
      alert(err.message);
    } finally {
      setLockingSlot(false);
    }
  };

  const handleRequestSlot = async (e) => {
    e.preventDefault();
    setLockingSlot(true);
    try {
      const res = await fetch(`${API}/repo/${id}/slot-requests`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          label: slotLabel.trim(),
          purpose: slotPurpose,
          durationMinutes: Number(slotDuration),
          note: slotNote.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send slot request.");
      setRepo((prev) => ({
        ...prev,
        slotRequests: [...(prev.slotRequests || []), data.request],
      }));
      setSlotLabel("");
      setSlotNote("");
    } catch (err) {
      console.error(err);
      alert(err.message);
    } finally {
      setLockingSlot(false);
    }
  };

  const handleDecideRequest = async (requestId, action) => {
    setDecidingId(requestId);
    try {
      const res = await fetch(`${API}/repo/${id}/slot-requests/${requestId}`, {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update the request.");
      setRepo(data.repository);
    } catch (err) {
      console.error(err);
      alert(err.message);
    } finally {
      setDecidingId(null);
    }
  };

  const handleReleaseSlot = async (slotId) => {
    try {
      const res = await fetch(`${API}/repo/${id}/slot/${slotId}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed to release slot");
      const data = await res.json();
      setRepo(data.repository);
    } catch (err) {
      console.error(err);
      alert("Could not release slot.");
    }
  };

  const handleCreateIssue = async (e) => {
    e.preventDefault();
    if (!issueTitle.trim() || !issueDesc.trim()) return;

    setCreatingIssue(true);
    try {
      const res = await fetch(`${API}/issue/create/${id}`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          title: issueTitle.trim(),
          description: issueDesc.trim(),
        }),
      });
      if (!res.ok) throw new Error("Failed to create issue");
      const created = await res.json();
      setIssues((prev) => [created, ...prev]);
      setIssueTitle("");
      setIssueDesc("");
    } catch (err) {
      console.error(err);
      alert("Could not create issue.");
    } finally {
      setCreatingIssue(false);
    }
  };

  const handleToggleIssue = async (issue) => {
    const nextStatus = issue.status === "open" ? "closed" : "open";
    try {
      const res = await fetch(`${API}/issue/update/${issue._id}`, {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          title: issue.title,
          description: issue.description,
          status: nextStatus,
        }),
      });
      if (!res.ok) throw new Error("Failed to update issue");
      const data = await res.json();
      setIssues((prev) =>
        prev.map((item) => (item._id === issue._id ? data.issue : item))
      );
    } catch (err) {
      console.error(err);
      alert("Could not update issue.");
    }
  };

  const handleDeleteIssue = async (issueId) => {
    try {
      const res = await fetch(`${API}/issue/delete/${issueId}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed to delete issue");
      setIssues((prev) => prev.filter((item) => item._id !== issueId));
    } catch (err) {
      console.error(err);
      alert("Could not delete issue.");
    }
  };

  const handleFileUpload = async (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;

    setUploadingFiles(true);
    try {
      const readFile = (file) =>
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

      const filesPayload = await Promise.all(selected.map(readFile));
      const res = await fetch(`${API}/repo/${id}/files`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ files: filesPayload }),
      });

      if (!res.ok)
        throw await errorFrom(
          res,
          "Could not upload file(s). Please try smaller text/code files."
        );
      const data = await res.json();
      setRepo(data.repository);
    } catch (err) {
      console.error("File upload error:", err);
      alert(err.message);
    } finally {
      setUploadingFiles(false);
      e.target.value = "";
    }
  };

  const handleDeleteFile = async (fileId) => {
    try {
      const res = await fetch(`${API}/repo/${id}/files/${fileId}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!res.ok) throw await errorFrom(res, "Could not delete file.");
      const data = await res.json();
      setRepo(data.repository);
      if (previewFileId === fileId) setPreviewFileId(null);
    } catch (err) {
      console.error(err);
      alert(err.message);
    }
  };

  const handleDownloadFile = (file) => {
    const blob = new Blob([file.content], {
      type: file.mimeType || "text/plain",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateCommit = async (e) => {
    e.preventDefault();
    if (!commitMsg.trim() || committing) return;
    setCommitting(true);
    try {
      const res = await fetch(`${API}/repo/${id}/commits`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          message: commitMsg.trim(),
          branch: commitBranch.trim() || "main",
        }),
      });
      if (!res.ok) throw await errorFrom(res, "Could not create commit.");
      const data = await res.json();
      setRepo(data.repository);
      setCommitMsg("");
    } catch (err) {
      console.error(err);
      alert(err.message);
    } finally {
      setCommitting(false);
    }
  };

  const handleRevertCommit = async (commit) => {
    if (
      !window.confirm(
        `Revert files to commit ${commit.hash} ("${commit.message}")?`
      )
    ) {
      return;
    }
    setRevertingId(commit._id);
    try {
      const res = await fetch(`${API}/repo/${id}/commits/${commit._id}/revert`, {
        method: "POST",
        headers: authHeaders(),
      });
      if (!res.ok) throw await errorFrom(res, "Could not revert to this commit.");
      const data = await res.json();
      setRepo(data.repository);
    } catch (err) {
      console.error(err);
      alert(err.message);
    } finally {
      setRevertingId(null);
    }
  };

  const handleFork = async () => {
    if (forking) return;
    setForking(true);
    try {
      const res = await fetch(`${API}/repo/${id}/fork`, {
        method: "POST",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed to fork repository");
      const data = await res.json();
      navigate(`/repo/${data.repositoryID}`);
    } catch (err) {
      console.error(err);
      alert("Could not fork repository.");
    } finally {
      setForking(false);
    }
  };

  const handleCreatePr = async (e) => {
    e.preventDefault();
    if (!prTitle.trim() || creatingPr) return;
    setCreatingPr(true);
    try {
      const res = await fetch(`${API}/repo/${id}/pulls`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          title: prTitle.trim(),
          sourceBranch: prBranch.trim() || "feature",
          targetBranch: "main",
          description: prDesc.trim(),
        }),
      });
      if (!res.ok) throw new Error("Failed to open pull request");
      const data = await res.json();
      setRepo(data.repository);
      setPrTitle("");
      setPrDesc("");
    } catch (err) {
      console.error(err);
      alert("Could not open pull request.");
    } finally {
      setCreatingPr(false);
    }
  };

  const handleDecidePr = async (prId, action) => {
    setDecidingPrId(prId);
    try {
      const res = await fetch(`${API}/repo/${id}/pulls/${prId}`, {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw await errorFrom(res, "Could not update pull request.");
      const data = await res.json();
      setRepo(data.repository);
    } catch (err) {
      console.error(err);
      alert(err.message);
    } finally {
      setDecidingPrId(null);
    }
  };

  const commitHistory = [...(repo?.commits || [])].reverse();
  const pullRequests = [...(repo?.pullRequests || [])].reverse();

  const activeSlots = (repo?.slots || []).filter(
    (s) => new Date(s.expiresAt).getTime() > now
  );
  const blockingSlot =
    activeSlots.find(
      (s) => String(s.lockedById || ownerId) !== String(userId)
    ) || null;
  const repoLocked = Boolean(blockingSlot);
  const lockedTitle = blockingSlot
    ? `Locked by ${blockingSlot.lockedBy} until ${new Date(
        blockingSlot.expiresAt
      ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
    : undefined;
  const slotRequests = [...(repo?.slotRequests || [])].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );
  const pendingRequests = slotRequests.filter((r) => r.status === "pending");
  const openIssues = issues.filter((i) => i.status !== "closed");
  const closedIssues = issues.filter((i) => i.status === "closed");

  return (
    <>
      <Navbar />
      <main className="repo-detail-page">
        <div className="repo-breadcrumb">
          <Link to="/">← Back to Dashboard</Link>
        </div>

        {loading ? (
          <p className="repo-detail-status">Loading repository...</p>
        ) : error ? (
          <div className="repo-detail-empty">
            <h3>{error}</h3>
            <Link to="/">Return to Dashboard</Link>
          </div>
        ) : (
          <>
            <header className="repo-detail-header">
              <div className="repo-detail-title-row">
                <h2>{repo.name}</h2>
                <span className="repo-badge">
                  {repo.visibility === false ? "Private" : "Public"}
                </span>
              </div>

              <div className="repo-detail-actions">
                <StarButton
                  repoId={repo._id}
                  starred={starred}
                  onChange={(_, nowStarred) => setStarred(nowStarred)}
                />
                <button
                  type="button"
                  className="gh-nav-btn"
                  onClick={handleFork}
                  disabled={forking}
                >
                  {forking ? "Forking..." : `Fork (${repo.forksCount || 0})`}
                </button>
                {isOwner && (
                  <>
                    <button
                      type="button"
                      className="gh-nav-btn"
                      onClick={handleToggleVisibility}
                    >
                      Make {repo.visibility === false ? "Public" : "Private"}
                    </button>
                    <button
                      type="button"
                      className="repo-danger-btn"
                      onClick={handleDelete}
                      disabled={repoLocked}
                      title={lockedTitle}
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            </header>

            <p className="repo-detail-desc">
              {repo.description || "No description provided."}
            </p>

            {!isOwner && ownerId && (
              <section className="creator-card" aria-label="Repository Creator">
                <div className="creator-left">
                  <div className="creator-avatar">
                    {(
                      creatorInfo?.username ||
                      (typeof repo.owner === "object" ? repo.owner?.username : "") ||
                      "U"
                    )
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div>
                    <div className="creator-name-row">
                      <Link
                        to={`/profile/${ownerId}`}
                        className="creator-name creator-name-link"
                      >
                        {creatorInfo?.username ||
                          (typeof repo.owner === "object"
                            ? repo.owner?.username
                            : "Repository Creator")}
                      </Link>
                      <span className="creator-role-pill">Creator</span>
                    </div>
                    <p className="creator-meta">
                      {creatorInfo
                        ? `${creatorInfo.publicRepoCount} public ${
                            creatorInfo.publicRepoCount === 1 ? "repo" : "repos"
                          } · ${creatorInfo.connectionCount} ${
                            creatorInfo.connectionCount === 1
                              ? "connection"
                              : "connections"
                          }`
                        : "SlotLock creator"}
                    </p>
                  </div>
                </div>
                <div className="creator-actions">
                  <button
                    type="button"
                    className={`creator-connect-btn${
                      connectStatus === "connected" ? " is-connected" : ""
                    }`}
                    disabled={
                      connectBusy ||
                      connectStatus === "pending_sent" ||
                      connectStatus === "connected"
                    }
                    onClick={handleConnectAction}
                  >
                    {connectStatus === "connected"
                      ? "Connected"
                      : connectStatus === "pending_sent"
                        ? "Request Sent"
                        : connectStatus === "pending_received"
                          ? "Accept Connect"
                          : "+ Connect"}
                  </button>
                  <button
                    type="button"
                    className="gh-nav-btn"
                    onClick={() => navigate(`/messages/${ownerId}`)}
                  >
                    Message
                  </button>
                </div>
              </section>
            )}

            {/* SlotLock — Active Time Slots */}
            <section className="slotlock-card">
              <div className="slotlock-header">
                <div>
                  <h3>SlotLock — Reserve a Slot</h3>
                  <p className="slotlock-sub">
                    {isOwner
                      ? "Lock a deploy window, code review, or focus session on this repository, and review slot requests from other users."
                      : "Only the owner can lock slots here. Send a request and the owner can approve it."}
                  </p>
                </div>
                <span className="slot-pill">{activeSlots.length} active</span>
              </div>

              {blockingSlot && (
                <div className="slot-lock-banner" role="status">
                  <strong>
                    Locked by {blockingSlot.lockedBy} for &ldquo;
                    {blockingSlot.label}&rdquo; ({blockingSlot.purpose}) until{" "}
                    {new Date(blockingSlot.expiresAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    .
                  </strong>
                  <span>
                    Merges, commits, reverts, and file changes are blocked until
                    it ends
                    {isOwner ? ". Release the slot below to override." : "."}
                  </span>
                </div>
              )}

              <form
                className={`slotlock-form${isOwner ? "" : " is-request"}`}
                onSubmit={isOwner ? handleLockSlot : handleRequestSlot}
              >
                <input
                  type="text"
                  placeholder="Slot label (e.g. v2.1 production deploy)"
                  value={slotLabel}
                  onChange={(e) => setSlotLabel(e.target.value)}
                />
                {!isOwner && (
                  <input
                    type="text"
                    placeholder="Note for the owner (optional)"
                    value={slotNote}
                    onChange={(e) => setSlotNote(e.target.value)}
                  />
                )}
                <select
                  value={slotPurpose}
                  onChange={(e) => setSlotPurpose(e.target.value)}
                >
                  <option value="Deploy Window">Deploy Window</option>
                  <option value="Code Review">Code Review</option>
                  <option value="Pair Programming">Pair Programming</option>
                  <option value="Focus Lock">Focus Lock</option>
                </select>
                <select
                  value={slotDuration}
                  onChange={(e) => setSlotDuration(Number(e.target.value))}
                >
                  <option value={15}>15 min</option>
                  <option value={30}>30 min</option>
                  <option value={60}>60 min</option>
                </select>
                <button
                  type="submit"
                  className="repo-primary-btn"
                  disabled={lockingSlot || (isOwner && activeSlots.length > 0)}
                  title={
                    isOwner && activeSlots.length > 0
                      ? "Release the active slot before locking a new one"
                      : undefined
                  }
                >
                  {isOwner
                    ? lockingSlot
                      ? "Locking..."
                      : "Lock Slot"
                    : lockingSlot
                      ? "Sending..."
                      : "Request Slot"}
                </button>
              </form>

              {activeSlots.length === 0 ? (
                <p className="repo-detail-status">
                  No active slots locked. Repository is free.
                </p>
              ) : (
                <div className="slot-list">
                  {activeSlots.map((slot) => (
                    <div key={slot._id} className="slot-item">
                      <div>
                        <span className="slot-purpose">{slot.purpose}</span>
                        <strong className="slot-label">{slot.label}</strong>
                        <span className="slot-meta">
                          Locked by {slot.lockedBy} · until{" "}
                          {new Date(slot.expiresAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      {isOwner && (
                        <button
                          type="button"
                          className="gh-nav-btn"
                          onClick={() => handleReleaseSlot(slot._id)}
                        >
                          Release
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {isOwner && pendingRequests.length > 0 && (
                <div className="slot-requests">
                  <h4 className="slot-requests-title">
                    Pending requests ({pendingRequests.length})
                  </h4>
                  <div className="slot-list">
                    {pendingRequests.map((request) => (
                      <div key={request._id} className="slot-item">
                        <div>
                          <span className="slot-purpose">{request.purpose}</span>
                          <strong className="slot-label">
                            {request.label || request.purpose}
                          </strong>
                          <span className="slot-meta">
                            Requested by {request.requesterName} ·{" "}
                            {request.durationMinutes} min
                          </span>
                          {request.note && (
                            <span className="slot-meta">“{request.note}”</span>
                          )}
                        </div>
                        <div className="slot-request-actions">
                          <button
                            type="button"
                            className="repo-primary-btn"
                            disabled={decidingId === request._id}
                            onClick={() =>
                              handleDecideRequest(request._id, "approve")
                            }
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="gh-nav-btn"
                            disabled={decidingId === request._id}
                            onClick={() =>
                              handleDecideRequest(request._id, "decline")
                            }
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!isOwner && slotRequests.length > 0 && (
                <div className="slot-requests">
                  <h4 className="slot-requests-title">Your requests</h4>
                  <div className="slot-list">
                    {slotRequests.map((request) => (
                      <div key={request._id} className="slot-item">
                        <div>
                          <span className="slot-purpose">{request.purpose}</span>
                          <strong className="slot-label">
                            {request.label || request.purpose}
                          </strong>
                          <span className="slot-meta">
                            {request.durationMinutes} min · sent{" "}
                            {new Date(request.createdAt).toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <span className={`slot-status is-${request.status}`}>
                          {request.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Repository Files */}
            <section className="repo-content-card">
              <div className="files-header">
                <h3>Files</h3>
                {isOwner && (
                  <label
                    className={`repo-primary-btn upload-label${repoLocked ? " is-locked" : ""}`}
                    title={lockedTitle}
                  >
                    {uploadingFiles ? "Uploading..." : "+ Upload files"}
                    <input
                      type="file"
                      multiple
                      onChange={handleFileUpload}
                      disabled={uploadingFiles || repoLocked}
                      style={{ display: "none" }}
                    />
                  </label>
                )}
              </div>

              {!repo.files || repo.files.length === 0 ? (
                <p className="repo-detail-status">
                  {isOwner
                    ? 'No files uploaded yet. Click "+ Upload files" to add files to this repository.'
                    : "No files uploaded to this repository yet."}
                </p>
              ) : (
                <ul className="file-list">
                  {repo.files.map((file) => (
                    <li key={file._id} className="file-row">
                      <div className="file-row-top">
                        <div>
                          <strong className="file-name">{file.name}</strong>
                          <span className="file-meta">
                            {(file.size / 1024).toFixed(1)} KB
                          </span>
                        </div>
                        <div className="file-actions">
                          <button
                            type="button"
                            className="gh-nav-btn"
                            onClick={() =>
                              setPreviewFileId(
                                previewFileId === file._id ? null : file._id
                              )
                            }
                          >
                            {previewFileId === file._id ? "Hide" : "View"}
                          </button>
                          <button
                            type="button"
                            className="gh-nav-btn"
                            onClick={() => handleDownloadFile(file)}
                          >
                            Download
                          </button>
                          {isOwner && (
                            <button
                              type="button"
                              className="repo-danger-btn"
                              onClick={() => handleDeleteFile(file._id)}
                              disabled={repoLocked}
                              title={lockedTitle}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                      {previewFileId === file._id && (
                        <pre className="file-preview">{file.content}</pre>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Version Control — Commits */}
            <section className="repo-content-card">
              <div className="files-header">
                <h3>Version Control (Commits)</h3>
                <span className="gh-count-pill">{commitHistory.length}</span>
              </div>

              {isOwner && (
                <form className="commit-form" onSubmit={handleCreateCommit}>
                  <input
                    type="text"
                    className="commit-branch-input"
                    value={commitBranch}
                    onChange={(e) => setCommitBranch(e.target.value)}
                    placeholder="Branch (e.g. main)"
                  />
                  <input
                    type="text"
                    required
                    value={commitMsg}
                    onChange={(e) => setCommitMsg(e.target.value)}
                    placeholder="Commit message (snapshots current files)"
                  />
                  <button
                    type="submit"
                    className="repo-primary-btn"
                    disabled={committing || !commitMsg.trim() || repoLocked}
                    title={lockedTitle}
                  >
                    {committing ? "Committing..." : "Commit"}
                  </button>
                </form>
              )}

              {commitHistory.length === 0 ? (
                <p className="repo-detail-status">
                  No commits yet. Upload files or create a commit to save a
                  version snapshot.
                </p>
              ) : (
                <ul className="commit-list">
                  {commitHistory.map((commit) => (
                    <li key={commit._id} className="commit-row">
                      <div className="commit-main">
                        <div className="commit-top">
                          <code className="commit-hash">{commit.hash}</code>
                          <span className="commit-branch-pill">
                            {commit.branch || "main"}
                          </span>
                          <strong className="commit-msg">{commit.message}</strong>
                        </div>
                        <span className="commit-meta">
                          {commit.author || "Owner"} ·{" "}
                          {(commit.filesSnapshot || []).length}{" "}
                          {(commit.filesSnapshot || []).length === 1
                            ? "file"
                            : "files"}{" "}
                          ·{" "}
                          {new Date(commit.createdAt).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      {isOwner && (
                        <button
                          type="button"
                          className="gh-nav-btn"
                          disabled={revertingId === commit._id || repoLocked}
                          title={lockedTitle}
                          onClick={() => handleRevertCommit(commit)}
                        >
                          {revertingId === commit._id ? "Reverting..." : "Revert"}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Pull Requests */}
            <section className="repo-content-card">
              <div className="files-header">
                <h3>Pull Requests</h3>
                <span className="gh-count-pill">{pullRequests.length}</span>
              </div>

              <form className="commit-form" onSubmit={handleCreatePr}>
                <input
                  type="text"
                  value={prBranch}
                  onChange={(e) => setPrBranch(e.target.value)}
                  placeholder="Source branch"
                />
                <input
                  type="text"
                  required
                  value={prTitle}
                  onChange={(e) => setPrTitle(e.target.value)}
                  placeholder="Pull request title"
                />
                <button
                  type="submit"
                  className="repo-primary-btn"
                  disabled={creatingPr || !prTitle.trim()}
                >
                  {creatingPr ? "Opening..." : "Open PR"}
                </button>
              </form>

              {pullRequests.length === 0 ? (
                <p className="repo-detail-status">No pull requests yet.</p>
              ) : (
                <ul className="commit-list">
                  {pullRequests.map((pr) => (
                    <li key={pr._id} className="commit-row">
                      <div className="commit-main">
                        <div className="commit-top">
                          <span className={`slot-status is-${pr.status === "merged" ? "approved" : pr.status === "closed" ? "declined" : "pending"}`}>
                            {pr.status}
                          </span>
                          <strong className="commit-msg">{pr.title}</strong>
                          <span className="commit-branch-pill">
                            {pr.sourceBranch} → {pr.targetBranch}
                          </span>
                        </div>
                        <span className="commit-meta">
                          Opened by {pr.authorName} ·{" "}
                          {new Date(pr.createdAt).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      {isOwner && pr.status === "open" && (
                        <div className="slot-request-actions">
                          <button
                            type="button"
                            className="repo-primary-btn"
                            disabled={decidingPrId === pr._id || repoLocked}
                            title={lockedTitle}
                            onClick={() => handleDecidePr(pr._id, "merge")}
                          >
                            Merge
                          </button>
                          <button
                            type="button"
                            className="gh-nav-btn"
                            disabled={decidingPrId === pr._id}
                            onClick={() => handleDecidePr(pr._id, "close")}
                          >
                            Close
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Repository Content */}
            <section className="repo-content-card">
              <h3>Repository Content</h3>
              {!repo.content || repo.content.filter(Boolean).length === 0 ? (
                <p className="repo-detail-status">
                  No files or notes added yet.
                </p>
              ) : (
                <ul className="repo-content-list">
                  {repo.content.filter(Boolean).map((entry, idx) => (
                    <li key={idx} className="repo-content-item">
                      <pre>{entry}</pre>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Issues Mini Kanban Board */}
            <section className="repo-content-card">
              <h3>Issues Board</h3>
              <form className="issue-form" onSubmit={handleCreateIssue}>
                <input
                  type="text"
                  required
                  placeholder="Issue title"
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                />
                <input
                  type="text"
                  required
                  placeholder="Short description"
                  value={issueDesc}
                  onChange={(e) => setIssueDesc(e.target.value)}
                />
                <button
                  type="submit"
                  className="repo-primary-btn"
                  disabled={creatingIssue}
                >
                  {creatingIssue ? "Adding..." : "Add Issue"}
                </button>
              </form>

              <div className="kanban-grid">
                <div className="kanban-col">
                  <div className="kanban-col-header">
                    <span>Open</span>
                    <span className="gh-count-pill">{openIssues.length}</span>
                  </div>
                  {openIssues.length === 0 ? (
                    <p className="repo-detail-status">No open issues.</p>
                  ) : (
                    openIssues.map((issue) => (
                      <div key={issue._id} className="kanban-card">
                        <strong>{issue.title}</strong>
                        <p>{issue.description}</p>
                        <div className={`kanban-card-actions${isOwner ? "" : " is-hidden"}`}>
                          <button
                            type="button"
                            className="gh-nav-btn"
                            onClick={() => handleToggleIssue(issue)}
                          >
                            Close
                          </button>
                          <button
                            type="button"
                            className="repo-danger-btn"
                            onClick={() => handleDeleteIssue(issue._id)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="kanban-col">
                  <div className="kanban-col-header">
                    <span>Closed</span>
                    <span className="gh-count-pill">{closedIssues.length}</span>
                  </div>
                  {closedIssues.length === 0 ? (
                    <p className="repo-detail-status">No closed issues.</p>
                  ) : (
                    closedIssues.map((issue) => (
                      <div key={issue._id} className="kanban-card is-closed">
                        <strong>{issue.title}</strong>
                        <p>{issue.description}</p>
                        <div className={`kanban-card-actions${isOwner ? "" : " is-hidden"}`}>
                          <button
                            type="button"
                            className="gh-nav-btn"
                            onClick={() => handleToggleIssue(issue)}
                          >
                            Reopen
                          </button>
                          <button
                            type="button"
                            className="repo-danger-btn"
                            onClick={() => handleDeleteIssue(issue._id)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>

            {isOwner && (
              <form className="repo-update-card" onSubmit={handleUpdate}>
                <h3>Update Repository</h3>
                <div className="repo-form-field">
                  <label htmlFor="edit-desc">Description</label>
                  <input
                    id="edit-desc"
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                  />
                </div>
                <div className="repo-form-field">
                  <label htmlFor="add-content">Add note / file snippet</label>
                  <textarea
                    id="add-content"
                    rows={3}
                    placeholder="Add a commit note, README section, or code snippet..."
                    value={newContent}
                    onChange={(e) => setNewContent(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="repo-primary-btn"
                  disabled={saving || repoLocked}
                  title={lockedTitle}
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </form>
            )}
          </>
        )}
      </main>
    </>
  );
};

export default RepoDetail;
