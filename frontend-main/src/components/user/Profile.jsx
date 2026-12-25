import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import "./profile.css";
import "../repo/repo.css";
import Navbar from "../Navbar";
import { UnderlineNav } from "@primer/react";
import { BookIcon, StarIcon } from "@primer/octicons-react";
import HeatMapProfile from "./HeatMap";
import { useAuth } from "../../authContext";
import { API_URL, authHeaders } from "../../api";

const formatDate = (value) => {
  if (!value) return null;
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const Profile = () => {
  const { id: routeProfileId } = useParams();
  const navigate = useNavigate();
  const { setCurrentUser } = useAuth();
  const myUserId = localStorage.getItem("userId");
  const targetUserId = routeProfileId || myUserId;
  const isOwnProfile = Boolean(myUserId && String(targetUserId) === String(myUserId));

  const [userDetails, setUserDetails] = useState(null);
  const [repositories, setRepositories] = useState([]);

  useEffect(() => {
    if (!targetUserId) return;

    const fetchProfile = async () => {
      try {
        const [profileRes, reposRes] = await Promise.all([
          axios.get(`${API_URL}/userProfile/${targetUserId}`),
          // The API answers 404 when the user has no repositories yet
          axios.get(`${API_URL}/repo/user/${targetUserId}`, {
            headers: authHeaders(),
            validateStatus: (status) => status === 200 || status === 404,
          }),
        ]);

        setUserDetails(profileRes.data);
        setRepositories(
          reposRes.status === 200 && Array.isArray(reposRes.data.repositories)
            ? reposRes.data.repositories
            : []
        );
      } catch (err) {
        console.error("Cannot fetch user details: ", err);
      }
    };

    fetchProfile();
  }, [targetUserId]);

  const username = userDetails?.username || "";
  const initials = (username || "U").slice(0, 2).toUpperCase();
  const starredCount = userDetails?.starRepos?.length ?? 0;
  const followingCount = userDetails?.followedUsers?.length ?? 0;
  const connectionsCount = userDetails?.connections?.length ?? 0;

  return (
    <>
      <Navbar />
      <div className="profile-subnav">
        <div className="profile-subnav-inner">
          <UnderlineNav aria-label="Profile navigation">
            <UnderlineNav.Item
              aria-current="page"
              icon={BookIcon}
              sx={{
                backgroundColor: "transparent",
                color: "#eef0ff",
                "&:hover": {
                  color: "#eef0ff",
                  backgroundColor: "rgba(124, 58, 237, 0.14)",
                },
              }}
            >
              Overview
            </UnderlineNav.Item>

            <UnderlineNav.Item
              onClick={() => navigate("/stars")}
              icon={StarIcon}
              counter={starredCount}
              sx={{
                backgroundColor: "transparent",
                color: "#9499b8",
                cursor: "pointer",
                "&:hover": {
                  color: "#eef0ff",
                  backgroundColor: "rgba(124, 58, 237, 0.14)",
                },
              }}
            >
              Starred repositories
            </UnderlineNav.Item>
          </UnderlineNav>
        </div>
      </div>

      <div className="profile-page-wrapper">
        <aside className="user-profile-section">
          <div className="profile-image">{initials}</div>

          <div className="name">
            <h3>{username}</h3>
            {userDetails?.email && (
              <p className="profile-email">{userDetails.email}</p>
            )}
          </div>

          <div className="profile-stats">
            <span>
              <strong>{repositories.length}</strong> repositories
            </span>
            <span className="profile-stat-dot">·</span>
            <button
              type="button"
              className="profile-stat-link"
              onClick={() => navigate("/messages")}
            >
              <strong>{connectionsCount}</strong> connections
            </button>
            <span className="profile-stat-dot">·</span>
            <button
              type="button"
              className="profile-stat-link"
              onClick={() => navigate("/stars")}
            >
              <strong>{starredCount}</strong> starred
            </button>
            <span className="profile-stat-dot">·</span>
            <span>
              <strong>{followingCount}</strong> following
            </span>
          </div>

          {isOwnProfile ? (
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem("token");
                localStorage.removeItem("userId");
                setCurrentUser(null);
                window.location.href = "/auth";
              }}
              id="logout"
              className="logout-btn"
            >
              Sign out
            </button>
          ) : (
            <button
              type="button"
              className="repo-primary-btn"
              onClick={() => navigate(`/messages/${targetUserId}`)}
            >
              Message {username}
            </button>
          )}
        </aside>

        <main className="heat-map-section">
          <HeatMapProfile repositories={repositories} />

          <section className="profile-repos">
            <h3 className="profile-repos-title">Repositories</h3>
            {repositories.length === 0 ? (
              <p className="profile-empty">No repositories yet.</p>
            ) : (
              <div className="profile-repo-list">
                {repositories.map((repo) => (
                  <article key={repo._id} className="repo-card">
                    <div className="repo-card-top">
                      <h4 className="repo-card-title">
                        <Link to={`/repo/${repo._id}`} className="repo-link">
                          {repo.name}
                        </Link>
                      </h4>
                      <span className="repo-badge">
                        {repo.visibility === false ? "Private" : "Public"}
                      </span>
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
            )}
          </section>
        </main>
      </div>
    </>
  );
};

export default Profile;
