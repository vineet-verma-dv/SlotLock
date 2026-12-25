import React, { useState } from "react";
import { StarFillIcon, StarIcon } from "@primer/octicons-react";
import { API_URL, authHeaders } from "../../api";
import "./repo.css";

// Toggles a repository star for the logged-in user.
// `onChange(repoId, nowStarred)` lets the parent page keep its list in sync.
const StarButton = ({ repoId, starred, onChange }) => {
  const [busy, setBusy] = useState(false);

  const toggleStar = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    const userId = localStorage.getItem("userId");
    if (!userId || busy) return;

    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/star/${userId}/${repoId}`, {
        method: starred ? "DELETE" : "PUT",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
      onChange(repoId, !starred);
    } catch (err) {
      console.error("Could not update star: ", err);
      alert("Could not update star. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={`gh-star-btn${starred ? " is-starred" : ""}`}
      onClick={toggleStar}
      disabled={busy}
      aria-pressed={starred}
    >
      {starred ? <StarFillIcon size={16} /> : <StarIcon size={16} />}
      <span>{starred ? "Starred" : "Star"}</span>
    </button>
  );
};

export default StarButton;
