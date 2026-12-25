import React, { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Navbar from "../Navbar";
import { API_URL as API, authHeaders } from "../../api";
import "./messages.css";

const Messages = () => {
  const { userId: routeUserId } = useParams();
  const navigate = useNavigate();
  const myUserId = localStorage.getItem("userId");
  const bottomRef = useRef(null);

  const [conversations, setConversations] = useState([]);
  const [connectRequests, setConnectRequests] = useState([]);
  const [connections, setConnections] = useState([]);
  const [activeUser, setActiveUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);

  const loadSidebar = async () => {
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
        setConnectRequests(
          Array.isArray(data.connectionRequests) ? data.connectionRequests : []
        );
        setConnections(Array.isArray(data.connections) ? data.connections : []);
      }
    } catch (err) {
      console.error("Error loading messages sidebar:", err);
    }
  };

  useEffect(() => {
    loadSidebar();
    const sidebarTimer = setInterval(loadSidebar, 10000);
    return () => clearInterval(sidebarTimer);
  }, []);

  useEffect(() => {
    if (!routeUserId) {
      setActiveUser(null);
      setMessages([]);
      return;
    }

    const loadThread = async (silent = false) => {
      if (!silent) setLoadingThread(true);
      try {
        const res = await fetch(`${API}/messages/${routeUserId}`, {
          headers: authHeaders(),
        });
        if (res.ok) {
          const data = await res.json();
          setActiveUser(data.otherUser || null);
          setMessages(Array.isArray(data.messages) ? data.messages : []);
        }
      } catch (err) {
        console.error("Error loading DM thread:", err);
      } finally {
        if (!silent) setLoadingThread(false);
      }
    };

    loadThread(false);
    const pollTimer = setInterval(() => loadThread(true), 4000);
    return () => clearInterval(pollTimer);
  }, [routeUserId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !routeUserId || sending) return;

    setSending(true);
    try {
      const res = await fetch(`${API}/messages/${routeUserId}`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error("Failed to send message");
      const data = await res.json();
      setMessages((prev) => [...prev, data.message]);
      setDraft("");
      loadSidebar();
    } catch (err) {
      console.error(err);
      alert("Could not send message.");
    } finally {
      setSending(false);
    }
  };

  const handleConnectDecision = async (fromUserId, action) => {
    try {
      const res = await fetch(`${API}/social/connect/${fromUserId}/${action}`, {
        method: "POST",
        headers: authHeaders(),
      });
      if (res.ok) {
        loadSidebar();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <>
      <Navbar />
      <main className="dm-page">
        <aside className="dm-sidebar">
          {connectRequests.length > 0 && (
            <section className="dm-sidebar-section">
              <h3 className="dm-sidebar-title">
                Connect Requests ({connectRequests.length})
              </h3>
              <div className="dm-request-list">
                {connectRequests.map((req) => (
                  <div key={req._id || req.from} className="dm-request-card">
                    <div className="dm-request-user">
                      <span className="dm-avatar">
                        {(req.fromUsername || "U").slice(0, 2).toUpperCase()}
                      </span>
                      <strong>{req.fromUsername}</strong>
                    </div>
                    <div className="dm-request-actions">
                      <button
                        type="button"
                        className="dm-accept-btn"
                        onClick={() => handleConnectDecision(req.from, "accept")}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="dm-decline-btn"
                        onClick={() =>
                          handleConnectDecision(req.from, "decline")
                        }
                      >
                        Ignore
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="dm-sidebar-section">
            <h3 className="dm-sidebar-title">Messages</h3>
            {conversations.length === 0 ? (
              <p className="dm-empty">
                No conversations yet. Open any repository and click Message on
                the creator&apos;s card to start a DM.
              </p>
            ) : (
              <div className="dm-conv-list">
                {conversations.map((conv) => (
                  <button
                    key={conv.userId}
                    type="button"
                    className={`dm-conv-item${
                      String(conv.userId) === String(routeUserId)
                        ? " is-active"
                        : ""
                    }`}
                    onClick={() => navigate(`/messages/${conv.userId}`)}
                  >
                    <span className="dm-avatar">
                      {(conv.username || "U").slice(0, 2).toUpperCase()}
                    </span>
                    <div className="dm-conv-info">
                      <strong>{conv.username}</strong>
                      <span className="dm-conv-preview">{conv.lastMessage}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {connections.length > 0 && (
            <section className="dm-sidebar-section">
              <h3 className="dm-sidebar-title">
                Connections ({connections.length})
              </h3>
              <div className="dm-conv-list">
                {connections.map((conn) => (
                  <button
                    key={conn._id}
                    type="button"
                    className={`dm-conv-item${
                      String(conn._id) === String(routeUserId)
                        ? " is-active"
                        : ""
                    }`}
                    onClick={() => navigate(`/messages/${conn._id}`)}
                  >
                    <span className="dm-avatar">
                      {(conn.username || "U").slice(0, 2).toUpperCase()}
                    </span>
                    <div className="dm-conv-info">
                      <strong>{conn.username}</strong>
                      <span className="dm-conv-preview">Connected</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </aside>

        <section className="dm-thread-panel">
          {!routeUserId ? (
            <div className="dm-thread-empty">
              <h3>Your Direct Messages</h3>
              <p>
                Select a conversation on the left, or click{" "}
                <strong>Message</strong> on any repository creator&apos;s card.
              </p>
            </div>
          ) : loadingThread ? (
            <div className="dm-thread-empty">Loading conversation...</div>
          ) : (
            <>
              <header className="dm-thread-header">
                <span className="dm-avatar">
                  {(activeUser?.username || "U").slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <h3>{activeUser?.username || "User"}</h3>
                  <span className="dm-thread-sub">Direct Message on SlotLock</span>
                </div>
              </header>

              <div className="dm-messages">
                {messages.length === 0 ? (
                  <p className="dm-empty">
                    No messages yet. Say hello to {activeUser?.username}!
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = String(msg.sender) === String(myUserId);
                    return (
                      <div
                        key={msg._id}
                        className={`dm-bubble ${isMine ? "is-mine" : "is-theirs"}`}
                      >
                        <p>{msg.text}</p>
                        <span className="dm-time">
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form className="dm-composer" onSubmit={handleSend}>
                <input
                  type="text"
                  placeholder={`Message ${activeUser?.username || ""}...`}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  disabled={sending}
                />
                <button
                  type="submit"
                  className="dm-send-btn"
                  disabled={sending || !draft.trim()}
                >
                  {sending ? "Sending..." : "Send"}
                </button>
              </form>
            </>
          )}
        </section>
      </main>
    </>
  );
};

export default Messages;
