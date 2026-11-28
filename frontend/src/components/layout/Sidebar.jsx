import {
  ArrowUpRight,
  BarChart3,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  Compass,
  CreditCard,
  CircleHelp,
  FileStack,
  LayoutDashboard,
  LogOut,
  Map,
  MessageSquareText,
  Gauge,
  Settings,
  Sparkles,
  UserRound,
  UserPlus,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { Button } from "../common";

const navigation = [
  {
    label: "WORKSPACE",
    items: [
      { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
      { to: "/job-analyzer", label: "AI Job Analyzer", icon: BriefcaseBusiness },
      { to: "/skill-gap", label: "Skill Gap Analyzer", icon: Sparkles },
      { to: "/interview-coach", label: "Interview Coach", icon: MessageSquareText },
      { to: "/career-roadmap", label: "AI Career Roadmap", icon: Map },
      { to: "/placement-readiness", label: "Placement Readiness", icon: Gauge },
      { to: "/career-discovery", label: "Career Path Discovery", icon: Compass },
    ],
  },
  {
    label: "CAREER",
    items: [
      { to: "/applications", label: "Job Applications", icon: FileStack },
      { to: "/career-progress", label: "Career Progress", icon: BarChart3 },
    ],
  },
];

export default function Sidebar({ mobileOpen, onClose }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [workspaceDialog, setWorkspaceDialog] = useState("");
  const [feedbackCategory, setFeedbackCategory] = useState("suggestion");
  const [feedbackText, setFeedbackText] = useState("");
  const workspaceRef = useRef(null);
  const workspaceButtonRef = useRef(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    function closeOnOutsideClick(event) {
      if (workspaceRef.current && !workspaceRef.current.contains(event.target)) {
        setWorkspaceOpen(false);
      }
    }

    function closeOnEscape(event) {
      if (event.key !== "Escape") return;
      setWorkspaceOpen(false);
      setWorkspaceDialog("");
      workspaceButtonRef.current?.focus();
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  useEffect(() => {
    if (workspaceDialog) dialogRef.current?.focus();
  }, [workspaceDialog]);

  function openWorkspaceDialog(dialog) {
    setWorkspaceOpen(false);
    setWorkspaceDialog(dialog);
  }

  function closeWorkspaceDialog() {
    setWorkspaceDialog("");
    workspaceButtonRef.current?.focus();
  }

  async function signOut() {
    let notice;
    try {
      await logout();
    } catch {
      notice = "You are signed out on this device, but the server could not confirm the logout.";
    }
    setWorkspaceOpen(false);
    onClose();
    navigate("/login", { replace: true, state: notice ? { notice } : undefined });
  }

  return (
    <>
      {mobileOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand-row">
          <Link to="/" className="brand" onClick={onClose}>
            <span className="brand-mark"><Compass size={21} strokeWidth={2.2} /></span>
            <span className="brand-copy">
              <strong>careerpilot</strong>
              <small>CAREER WORKSPACE</small>
            </span>
          </Link>
          <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="workspace-control" ref={workspaceRef}>
          <button
            ref={workspaceButtonRef}
            type="button"
            className="workspace-switcher"
            aria-haspopup="menu"
            aria-expanded={workspaceOpen}
            aria-controls="workspace-menu"
            onClick={() => setWorkspaceOpen((open) => !open)}
          >
            <span className="workspace-avatar">CP</span>
            <span className="workspace-switcher-copy"><strong>Personal workspace</strong><small>Free plan</small></span>
            <ChevronDown className={workspaceOpen ? "workspace-menu workspace-menu-open" : "workspace-menu"} size={16} />
          </button>
          <div
            className={workspaceOpen ? "workspace-popover workspace-popover-open" : "workspace-popover"}
            id="workspace-menu"
            role="menu"
            aria-label="Personal workspace"
            aria-hidden={!workspaceOpen}
          >
              <div className="workspace-popover-heading">
                <span className="workspace-avatar">CP</span>
                <span><strong>Personal Workspace</strong><small>Active workspace</small></span>
                <span className="workspace-plan-badge">Free Plan</span>
              </div>
              <Link to="/settings" role="menuitem" className="workspace-menu-item" onClick={() => { setWorkspaceOpen(false); onClose(); }}>
                <UserRound size={16} /><span>My Profile</span><ArrowUpRight size={13} />
              </Link>
              <Link to="/settings" role="menuitem" className="workspace-menu-item" onClick={() => { setWorkspaceOpen(false); onClose(); }}>
                <Settings size={16} /><span>Settings</span><ArrowUpRight size={13} />
              </Link>
              <button type="button" role="menuitem" className="workspace-menu-item" onClick={() => openWorkspaceDialog("plan")}>
                <CreditCard size={16} /><span>Plan &amp; Usage</span><ArrowUpRight size={13} />
              </button>
              <button type="button" role="menuitem" className="workspace-menu-item" onClick={() => openWorkspaceDialog("feedback")}>
                <CircleHelp size={16} /><span>Help &amp; Feedback</span><ArrowUpRight size={13} />
              </button>
              <button type="button" role="menuitem" className="workspace-menu-item workspace-menu-disabled" disabled>
                <UserPlus size={16} /><span>Invite Members</span><small>Coming Soon</small>
              </button>
              <div className="workspace-menu-divider" />
              <button type="button" role="menuitem" className="workspace-menu-item workspace-logout" onClick={signOut}>
                <LogOut size={16} /><span>Logout</span>
              </button>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={onClose}
                  className={({ isActive }) => `nav-link${isActive ? " nav-link-active" : ""}`}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <div className="tip-heading"><Sparkles size={16} /><span>Make progress daily</span></div>
            <p>Small, focused steps add up to meaningful career momentum.</p>
            <Link to="/career-progress" onClick={onClose}>View your progress <span>→</span></Link>
          </div>
          <NavLink
            to="/settings"
            onClick={onClose}
            className={({ isActive }) => `nav-link settings-link${isActive ? " nav-link-active" : ""}`}
          >
            <Settings size={18} strokeWidth={1.8} />
            <span>Settings</span>
          </NavLink>
          <div className="sidebar-footer">© 2026 CareerPilot</div>
        </div>
      </aside>
      {workspaceDialog && (
        <div className="modal-backdrop workspace-dialog-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeWorkspaceDialog();
        }}>
          <section
            ref={dialogRef}
            className="workspace-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="workspace-dialog-title"
            tabIndex={-1}
          >
            <div className="workspace-dialog-heading">
              <div>
                <span className="eyebrow">{workspaceDialog === "plan" ? "WORKSPACE" : "SUPPORT"}</span>
                <h2 id="workspace-dialog-title">{workspaceDialog === "plan" ? "Plan & Usage" : "Help & Feedback"}</h2>
              </div>
              <button type="button" className="icon-button" aria-label="Close dialog" onClick={closeWorkspaceDialog}>
                <X size={18} />
              </button>
            </div>
            {workspaceDialog === "plan" ? (
              <div className="workspace-usage">
                <div><span>Current plan</span><strong>Not available</strong></div>
                <div><span>Usage information</span><strong>Not available</strong></div>
                <p>Plan and usage records are not stored by this account. The “Free plan” workspace label is not a subscription record.</p>
                <Button variant="secondary" onClick={closeWorkspaceDialog}><Check size={15} />Done</Button>
              </div>
            ) : (
              <form className="workspace-feedback" onSubmit={(event) => event.preventDefault()}>
                <label className="field">
                  <span>Category</span>
                  <select value={feedbackCategory} onChange={(event) => setFeedbackCategory(event.target.value)}>
                    <option value="suggestion">Suggestion</option>
                    <option value="issue">Issue</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label className="field">
                  <span>Your feedback</span>
                  <textarea rows="4" maxLength="2000" value={feedbackText} onChange={(event) => setFeedbackText(event.target.value)} placeholder="Share a suggestion or describe an issue…" />
                </label>
                <p role="status">Feedback submission is not connected yet. Your message will not be sent or saved.</p>
                <div className="form-actions">
                  <Button type="button" variant="secondary" onClick={closeWorkspaceDialog}>Close</Button>
                  <Button type="submit" disabled><MessageSquareText size={15} />Submit unavailable</Button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </>
  );
}
