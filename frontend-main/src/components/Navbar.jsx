import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import logo from "../assets/slotlock-logo.svg";
import CommandPalette from "./CommandPalette";
import "./navbar.css";

const Navbar = () => {
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <header className="gh-header">
        <div className="gh-header-inner">
          <Link to="/" className="gh-brand">
            <img src={logo} alt="SlotLock Logo" className="gh-brand-logo" />
            <span className="gh-brand-name">SlotLock</span>
          </Link>

          <button
            type="button"
            className="gh-cmd-trigger"
            onClick={() => setCmdOpen(true)}
          >
            <span>Search...</span>
            <kbd>Ctrl K</kbd>
          </button>

          <div className="gh-nav-actions">
            <Link to="/create" className="gh-nav-btn gh-nav-btn-primary">
              <span className="gh-plus-icon">+</span>
              <span>New repository</span>
            </Link>
            <Link to="/messages" className="gh-nav-btn">
              Messages
            </Link>
            <Link to="/profile" className="gh-nav-btn">
              Profile
            </Link>
          </div>
        </div>
      </header>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </>
  );
};

export default Navbar;
