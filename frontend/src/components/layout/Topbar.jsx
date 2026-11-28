import { Bell, ChevronDown, Menu, Moon, Search, Sun, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";

const pages = [
  { title: "Overview", path: "/" },
  { title: "AI Job Analyzer", path: "/job-analyzer" },
  { title: "Skill Gap Analyzer", path: "/skill-gap" },
  { title: "Interview Coach", path: "/interview-coach" },
  { title: "Job Applications", path: "/applications" },
  { title: "Career Progress", path: "/career-progress" },
  { title: "Settings", path: "/settings" },
];

export default function Topbar({ onMenu }) {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState("");
  const searchRef = useRef(null);
  const page = pages.find((item) => item.path === location.pathname);
  const results = pages.filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    function closeMenus(event) {
      if (searchRef.current && !searchRef.current.contains(event.target)) setSearchOpen(false);
    }
    document.addEventListener("mousedown", closeMenus);
    return () => document.removeEventListener("mousedown", closeMenus);
  }, []);

  function choosePage(path) {
    navigate(path);
    setQuery("");
    setSearchOpen(false);
  }

  async function signOut() {
    let notice;
    try {
      await logout();
    } catch {
      notice = "You are signed out on this device, but the server could not confirm the logout.";
    }
    setMenuOpen("");
    navigate("/login", { replace: true, state: notice ? { notice } : undefined });
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="icon-button mobile-menu-button" onClick={onMenu} aria-label="Open navigation">
          <Menu size={20} />
        </button>
        <div className="breadcrumbs">
          <span className="breadcrumb-root">Workspace</span>
          <span className="breadcrumb-separator">/</span>
          <span className="breadcrumb-current">{page?.title || "Page not found"}</span>
        </div>
      </div>

      <div className="topbar-actions">
        <div className="global-search" ref={searchRef}>
          <Search size={16} />
          <input
            aria-label="Search CareerPilot pages"
            placeholder="Search"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setSearchOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && results[0]) choosePage(results[0].path);
              if (event.key === "Escape") setSearchOpen(false);
            }}
          />
          <kbd>⌘ K</kbd>
          {searchOpen && query && (
            <div className="search-results">
              <p className="dropdown-label">PAGES</p>
              {results.length ? results.map((item) => (
                <button key={item.path} onClick={() => choosePage(item.path)}>
                  <Search size={15} /><span>{item.title}</span><span className="search-result-enter">↵</span>
                </button>
              )) : <p className="search-empty">No pages found</p>}
            </div>
          )}
        </div>

        <div className="topbar-popover-wrap">
          <button
            className="icon-button topbar-icon"
            aria-label="Notifications"
            aria-expanded={menuOpen === "notifications"}
            onClick={() => setMenuOpen(menuOpen === "notifications" ? "" : "notifications")}
          >
            <Bell size={18} />
          </button>
          {menuOpen === "notifications" && (
            <div className="popover notification-popover">
              <div className="popover-heading"><strong>Notifications</strong></div>
              <p className="quiet-empty">A notification feed is not available yet.</p>
            </div>
          )}
        </div>

        <button className="icon-button topbar-icon theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}>
          {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
        </button>

        <div className="topbar-popover-wrap">
          <button
            className="profile-button"
            onClick={() => setMenuOpen(menuOpen === "profile" ? "" : "profile")}
            aria-expanded={menuOpen === "profile"}
          >
            <span className="profile-avatar">{(user?.fullName || "JD").split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span>
            <span className="profile-copy"><strong>{user?.fullName || "CareerPilot user"}</strong><small>{user?.experienceLevel || "Job seeker"}</small></span>
            <ChevronDown size={15} />
          </button>
          {menuOpen === "profile" && (
            <div className="popover profile-popover">
              <div className="profile-popover-title"><span className="profile-avatar">{(user?.fullName || "JD").split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span><span><strong>{user?.fullName || "CareerPilot user"}</strong><small>{user?.email || ""}</small></span></div>
              <Link to="/settings" onClick={() => setMenuOpen("")}><UserRound size={15} />Profile settings</Link>
              <button className="profile-logout" type="button" onClick={signOut}>Sign out</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
