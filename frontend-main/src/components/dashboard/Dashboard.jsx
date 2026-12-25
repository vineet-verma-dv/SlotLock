import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import "./dashboard.css";
import Navbar from "../Navbar";
import StarButton from "../repo/StarButton";
import { API_URL as API, authHeaders } from "../../api";

const NEWS_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

const QUICK_PROMPTS = [
  "Write a README template",
  "Suggest a deploy checklist",
  "Explain Git branching",
];

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const Dashboard = () => {
  const [repositories, setRepositories] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestedRepositories, setSuggestedRepositories] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [starredIds, setStarredIds] = useState(new Set());
  const [username, setUsername] = useState("");

  const [aiNews, setAiNews] = useState([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsError, setNewsError] = useState("");

  // Center AI chat box
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");

  // Dashboard inbox (slot access requests + pull requests + issues on your repos)
  const [pendingRequests, setPendingRequests] = useState([]);
  const [openPullRequests, setOpenPullRequests] = useState([]);
  const [recentIssues, setRecentIssues] = useState([]);
  const [inboxLoading, setInboxLoading] = useState(true);
  const [decidingId, setDecidingId] = useState(null);

  // Messages card (recent DMs + pending connect requests)
  const [conversations, setConversations] = useState([]);
  const [connectRequestCount, setConnectRequestCount] = useState(0);

  const fetchAiNews = useCallback(async (forceRefresh = false) => {
    setNewsLoading(true);
    setNewsError("");
    try {
      const url = forceRefresh ? `${API}/ai-news?refresh=true` : `${API}/ai-news`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      const data = await response.json();
      setAiNews(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      console.error("Error while fetching AI news: ", err);
      setNewsError("Could not load live AI news.");
    } finally {
      setNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    const userId = localStorage.getItem("userId");

    const fetchRepositories = async () => {
      try {
        const response = await fetch(`${API}/repo/user/${userId}`, {
          headers: authHeaders(),
        });
        const data = await response.json();
        setRepositories(Array.isArray(data.repositories) ? data.repositories : []);
      } catch (err) {
        console.error("Error while fetching repositories: ", err);
      }
    };

    const fetchSuggestedRepositories = async () => {
      try {
        const response = await fetch(`${API}/repo/all`, {
          headers: authHeaders(),
        });
        const data = await response.json();
        setSuggestedRepositories(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Error while fetching repositories: ", err);
      }
    };

    const fetchStarredIds = async () => {
      if (!userId) return;
      try {
        const response = await fetch(`${API}/userProfile/${userId}`);
        const data = await response.json();
        if (data.username) setUsername(data.username);
        setStarredIds(new Set((data.starRepos || []).map(String)));
      } catch (err) {
        console.error("Error while fetching starred repositories: ", err);
      }
    };

    const fetchInbox = async () => {
      if (!userId) {
        setInboxLoading(false);
        return;
      }
      try {
        const response = await fetch(`${API}/dashboard/inbox`, {
          headers: authHeaders(),
        });
        if (response.ok) {
          const data = await response.json();
          setPendingRequests(
            Array.isArray(data.pendingRequests) ? data.pendingRequests : []
          );
          setOpenPullRequests(
            Array.isArray(data.openPullRequests) ? data.openPullRequests : []
          );
          setRecentIssues(
            Array.isArray(data.recentIssues) ? data.recentIssues : []
          );
        }
      } catch (err) {
        console.error("Error while fetching dashboard inbox: ", err);
      } finally {
        setInboxLoading(false);
      }
    };

    fetchRepositories();
    fetchSuggestedRepositories();
    fetchStarredIds();
    const fetchMessagesSummary = async () => {
      if (!userId) return;
      try {
        const [convRes, reqRes] = await Promise.all([
          fetch(`${API}/messages/conversations`, { headers: authHeaders() }),
          fetch(`${API}/social/requests`, { headers: authHeaders() }),
        ]);
        if (convRes.ok) {
          const data = await convRes.json();
          setConversations(
            Array.isArray(data.conversations) ? data.conversations : []
          );
        }
        if (reqRes.ok) {
          const data = await reqRes.json();
          setConnectRequestCount((data.connectionRequests || []).length);
        }
      } catch (err) {
        console.error("Error while fetching messages summary: ", err);
      }
    };

    fetchInbox();
    fetchMessagesSummary();
  }, []);

  useEffect(() => {
    fetchAiNews(false);
    const timer = setInterval(() => {
      fetchAiNews(true);
    }, NEWS_REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [fetchAiNews]);

  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q === "") {
      setSearchResults(repositories);
    } else {
      const seen = new Set();
      const allRepos = [...repositories, ...suggestedRepositories].filter(
        (repo) => {
          if (!repo?._id || seen.has(repo._id)) return false;
          seen.add(repo._id);
          return true;
        }
      );
      const filteredRepo = allRepos.filter(
        (repo) =>
          repo.name?.toLowerCase().includes(q) ||
          repo.description?.toLowerCase().includes(q)
      );
      setSearchResults(filteredRepo);
    }
  }, [searchQuery, repositories, suggestedRepositories]);

  const handleStarChange = (repoId, nowStarred) => {
    setStarredIds((prev) => {
      const next = new Set(prev);
      if (nowStarred) {
        next.add(repoId);
      } else {
        next.delete(repoId);
      }
      return next;
    });
  };

  const sendChatMessage = async (textOverride) => {
    const text = (typeof textOverride === "string" ? textOverride : chatInput).trim();
    if (!text || chatLoading) return;

    const historySnapshot = chatMessages;
    setChatMessages((prev) => [...prev, { role: "user", text }]);
    setChatInput("");
    setChatError("");
    setChatLoading(true);

    try {
      const res = await fetch(`${API}/ai-chat`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ message: text, history: historySnapshot }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not get a response from AI.");
      }
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", text: data.reply },
      ]);
    } catch (err) {
      console.error("AI chat error:", err);
      setChatError(err.message || "Could not reach SlotLock AI.");
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatSubmit = (e) => {
    e.preventDefault();
    sendChatMessage();
  };

  const handleChatKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendChatMessage();
    }
  };

  const handleDecidePr = async (pr, action) => {
    setDecidingId(pr._id);
    try {
      const res = await fetch(`${API}/repo/${pr.repoId}/pulls/${pr._id}`, {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not update pull request.");
      }
      setOpenPullRequests((prev) => prev.filter((item) => item._id !== pr._id));
    } catch (err) {
      console.error("Decide PR error:", err);
      alert(err.message);
    } finally {
      setDecidingId(null);
    }
  };

  const handleDecideRequest = async (reqItem, action) => {
    setDecidingId(reqItem._id);
    try {
      const res = await fetch(
        `${API}/repo/${reqItem.repoId}/slot-requests/${reqItem._id}`,
        {
          method: "PATCH",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ action }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not update the request.");
      }
      setPendingRequests((prev) => prev.filter((r) => r._id !== reqItem._id));
    } catch (err) {
      console.error("Decide request error:", err);
      alert(err.message);
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <>
      <Navbar />
      <section id="dashboard">
        <aside className="dash-sidebar-left">
          <div className="dash-card dash-left-card">
            <div className="dash-left-header">
              <div className="dash-left-title-group">
                <h3 className="dash-section-title">Repositories</h3>
                <span className="gh-count-pill">{searchResults.length}</span>
              </div>
              <Link to="/create" className="dash-new-mini-btn">
                New
              </Link>
            </div>

            <div id="search" className="dash-search-bar dash-left-search">
              <input
                type="text"
                value={searchQuery}
                placeholder="Find a repository..."
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {searchResults.length === 0 ? (
              <p className="dash-empty">
                {searchQuery
                  ? `No repositories matched "${searchQuery}".`
                  : "You don't have any repositories yet."}
              </p>
            ) : (
              <div className="dash-left-repo-list">
                {searchResults.map((repo) => (
                  <Link
                    key={repo._id}
                    to={`/repo/${repo._id}`}
                    className="dash-left-repo-row dash-left-repo-link"
                  >
                    <span className="dash-repo-dot" />
                    <span className="dash-left-repo-name">{repo.name}</span>
                  </Link>
                ))}
              </div>
            )}

            {!searchQuery && suggestedRepositories.length > 0 && (
              <div className="dash-suggested-block">
                <h4 className="dash-sub-title">Explore</h4>
                <div className="dash-left-repo-list">
                  {suggestedRepositories.slice(0, 6).map((repo) => (
                    <Link
                      key={repo._id}
                      to={`/repo/${repo._id}`}
                      className="dash-left-repo-row dash-left-repo-link"
                    >
                      <span className="dash-repo-dot is-explore" />
                      <span className="dash-left-repo-name">{repo.name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        <main className="dash-main">
          <section className="dash-ai-box" aria-label="SlotLock AI Assistant">
            <div className="dash-ai-top">
              <h2 className="dash-ai-greeting">
                {getGreeting()}
                {username ? `, ${username}` : ""}!
              </h2>
              <div className="dash-ai-top-right">
                <span className="dash-ai-badge">SlotLock AI</span>
                {chatMessages.length > 0 && (
                  <button
                    type="button"
                    className="dash-refresh-btn"
                    onClick={() => {
                      setChatMessages([]);
                      setChatError("");
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {chatMessages.length > 0 && (
              <div className="dash-ai-messages">
                {chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`dash-ai-msg is-${msg.role}`}
                  >
                    <span className="dash-ai-msg-role">
                      {msg.role === "user" ? username || "You" : "SlotLock AI"}
                    </span>
                    <div className="dash-ai-msg-text">{msg.text}</div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="dash-ai-msg is-assistant is-thinking">
                    <span className="dash-ai-msg-role">SlotLock AI</span>
                    <div className="dash-ai-msg-text">Thinking...</div>
                  </div>
                )}
              </div>
            )}

            {chatError && <p className="dash-ai-error">{chatError}</p>}

            <form className="dash-ai-composer" onSubmit={handleChatSubmit}>
              <textarea
                rows={4}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={handleChatKeyDown}
                placeholder="Ask anything about code, repos, or SlotLock..."
                disabled={chatLoading}
              />
              <div className="dash-ai-toolbar">
                <div className="dash-ai-chips">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="dash-ai-chip"
                      disabled={chatLoading}
                      onClick={() => sendChatMessage(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  className="dash-ai-send"
                  disabled={chatLoading || !chatInput.trim()}
                >
                  {chatLoading ? "Sending..." : "Send"}
                </button>
              </div>
            </form>
          </section>

          <section className="dash-feed-section">
            <div className="dash-feed-header">
              <div className="dash-feed-title-group">
                <h3>Slot Access Requests</h3>
                <span className="gh-count-pill">{pendingRequests.length}</span>
              </div>
            </div>

            {inboxLoading ? (
              <div className="dash-feed-empty">Loading requests...</div>
            ) : pendingRequests.length === 0 ? (
              <div className="dash-feed-empty">
                No pending slot access requests on your repositories.
              </div>
            ) : (
              <div className="dash-feed-list">
                {pendingRequests.map((reqItem) => (
                  <article key={reqItem._id} className="dash-inbox-card">
                    <div className="dash-inbox-main">
                      <div className="dash-inbox-top">
                        <span className="slot-purpose">{reqItem.purpose}</span>
                        <strong className="dash-inbox-title">
                          {reqItem.label || reqItem.purpose}
                        </strong>
                        <Link
                          to={`/repo/${reqItem.repoId}`}
                          className="dash-inbox-repo"
                        >
                          {reqItem.repoName}
                        </Link>
                      </div>
                      <p className="dash-inbox-meta">
                        Requested by <strong>{reqItem.requesterName}</strong> ·{" "}
                        {reqItem.durationMinutes} min
                      </p>
                      {reqItem.note && (
                        <p className="dash-inbox-note">&ldquo;{reqItem.note}&rdquo;</p>
                      )}
                    </div>
                    <div className="dash-inbox-actions">
                      <button
                        type="button"
                        className="dash-approve-btn"
                        disabled={decidingId === reqItem._id}
                        onClick={() => handleDecideRequest(reqItem, "approve")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="dash-decline-btn"
                        disabled={decidingId === reqItem._id}
                        onClick={() => handleDecideRequest(reqItem, "decline")}
                      >
                        Decline
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dash-feed-section">
            <div className="dash-feed-header">
              <div className="dash-feed-title-group">
                <h3>Pull Requests</h3>
                <span className="gh-count-pill">{openPullRequests.length}</span>
              </div>
            </div>

            {inboxLoading ? (
              <div className="dash-feed-empty">Loading pull requests...</div>
            ) : openPullRequests.length === 0 ? (
              <div className="dash-feed-empty">
                No open pull requests on your repositories.
              </div>
            ) : (
              <div className="dash-feed-list">
                {openPullRequests.map((pr) => (
                  <article key={pr._id} className="dash-inbox-card">
                    <div className="dash-inbox-main">
                      <div className="dash-inbox-top">
                        <span className="dash-issue-pill is-open">PR</span>
                        <Link
                          to={`/repo/${pr.repoId}`}
                          className="dash-inbox-title dash-inbox-link"
                        >
                          {pr.title}
                        </Link>
                        <Link
                          to={`/repo/${pr.repoId}`}
                          className="dash-inbox-repo"
                        >
                          {pr.repoName}
                        </Link>
                      </div>
                      <p className="dash-inbox-meta">
                        <strong>{pr.authorName}</strong> wants to merge{" "}
                        <code>{pr.sourceBranch}</code> →{" "}
                        <code>{pr.targetBranch}</code>
                      </p>
                    </div>
                    <div className="dash-inbox-actions">
                      <button
                        type="button"
                        className="dash-approve-btn"
                        disabled={decidingId === pr._id}
                        onClick={() => handleDecidePr(pr, "merge")}
                      >
                        Merge
                      </button>
                      <button
                        type="button"
                        className="dash-decline-btn"
                        disabled={decidingId === pr._id}
                        onClick={() => handleDecidePr(pr, "close")}
                      >
                        Close
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dash-feed-section">
            <div className="dash-feed-header">
              <div className="dash-feed-title-group">
                <h3>Issues on Your Repositories</h3>
                <span className="gh-count-pill">{recentIssues.length}</span>
              </div>
            </div>

            {inboxLoading ? (
              <div className="dash-feed-empty">Loading issues...</div>
            ) : recentIssues.length === 0 ? (
              <div className="dash-feed-empty">
                No issues have been raised on your repositories yet.
              </div>
            ) : (
              <div className="dash-feed-list">
                {recentIssues.map((issue) => (
                  <article key={issue._id} className="dash-inbox-card">
                    <div className="dash-inbox-main">
                      <div className="dash-inbox-top">
                        <span
                          className={`dash-issue-pill is-${issue.status || "open"}`}
                        >
                          {issue.status || "open"}
                        </span>
                        <Link
                          to={`/repo/${issue.repoId}`}
                          className="dash-inbox-title dash-inbox-link"
                        >
                          {issue.title}
                        </Link>
                        <Link
                          to={`/repo/${issue.repoId}`}
                          className="dash-inbox-repo"
                        >
                          {issue.repoName}
                        </Link>
                      </div>
                      {issue.description && (
                        <p className="dash-inbox-meta">{issue.description}</p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </main>

        <aside className="dash-sidebar-right">
          <div className="dash-card dash-news-card">
            <div className="dash-news-header">
              <div className="dash-news-title-group">
                <span className="dash-live-dot" aria-hidden="true" />
                <h3 className="dash-section-title">AI News</h3>
                <span className="dash-live-tag">LIVE</span>
              </div>
              <button
                type="button"
                className="dash-refresh-btn"
                onClick={() => fetchAiNews(true)}
                disabled={newsLoading}
              >
                {newsLoading ? "Updating..." : "Refresh"}
              </button>
            </div>

            {newsError ? (
              <p className="dash-news-error">{newsError}</p>
            ) : newsLoading && aiNews.length === 0 ? (
              <p className="dash-empty">Loading live AI news...</p>
            ) : aiNews.length === 0 ? (
              <p className="dash-empty">No AI news available right now.</p>
            ) : (
              <div className="dash-news-scroll">
                <ul className="dash-news-list">
                  {aiNews.map((item, idx) => (
                    <li key={item.url || idx}>
                      <span className="dash-timeline-date">{item.date}</span>
                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="dash-news-link"
                        >
                          {item.title}
                        </a>
                      ) : (
                        <p className="dash-timeline-title">{item.title}</p>
                      )}
                      {item.summary && (
                        <p className="dash-news-summary">{item.summary}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="dash-card dash-msg-card">
            <div className="dash-news-header">
              <div className="dash-news-title-group">
                <h3 className="dash-section-title">Messages</h3>
                {conversations.length > 0 && (
                  <span className="gh-count-pill">{conversations.length}</span>
                )}
              </div>
              <Link to="/messages" className="dash-refresh-btn dash-msg-open">
                Open
              </Link>
            </div>

            {connectRequestCount > 0 && (
              <Link to="/messages" className="dash-msg-requests">
                {connectRequestCount} pending connect{" "}
                {connectRequestCount === 1 ? "request" : "requests"}
              </Link>
            )}

            {conversations.length === 0 ? (
              <p className="dash-empty">
                No messages yet. Open a repository and message its creator.
              </p>
            ) : (
              <div className="dash-msg-list">
                {conversations.slice(0, 5).map((conv) => (
                  <Link
                    key={conv.userId}
                    to={`/messages/${conv.userId}`}
                    className="dash-msg-item"
                  >
                    <span className="dash-msg-avatar">
                      {(conv.username || "U").slice(0, 2).toUpperCase()}
                    </span>
                    <span className="dash-msg-info">
                      <strong>{conv.username}</strong>
                      <span className="dash-msg-preview">{conv.lastMessage}</span>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </aside>
      </section>
    </>
  );
};

export default Dashboard;
