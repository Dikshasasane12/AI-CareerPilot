import { useEffect, useState } from "react";
import { Check, Sun, UserRound } from "lucide-react";
import { Button, PageHeading, Panel } from "../components/common";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import api from "../services/api";

export default function Settings() {
  const { theme, setTheme } = useTheme();
  const { user, updateUser } = useAuth();
  const [profile, setProfile] = useState({ fullName: "", email: "", careerInterests: "" });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setProfile({
      fullName: user?.fullName || "",
      email: user?.email || "",
      careerInterests: (user?.careerInterests || []).join(", "),
    });
  }, [user]);

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      const response = await api.patch("/users/profile", {
        fullName: profile.fullName.trim(),
        email: profile.email.trim(),
        careerInterests: profile.careerInterests.split(",").map((interest) => interest.trim()).filter(Boolean),
      });
      updateUser(response.data.data.user);
      setSaved(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="PREFERENCES" title="Settings" description="Manage your account profile and workspace appearance." />
      <div className="settings-layout">
        <div className="settings-main">
          <Panel title="Profile settings" description="Profile information is saved to your authenticated CareerPilot account.">
            <form className="settings-form" onSubmit={saveProfile}>
              <div className="settings-profile-header"><span className="settings-avatar"><UserRound size={21} /></span><div><strong>Profile details</strong><small>Personalize your workspace</small></div></div>
              <label className="field"><span>Full name</span><input value={profile.fullName} onChange={(event) => setProfile({ ...profile, fullName: event.target.value })} minLength={2} maxLength={100} required /></label>
              <label className="field"><span>Email address</span><input type="email" value={profile.email} onChange={(event) => setProfile({ ...profile, email: event.target.value })} required /></label>
              <label className="field"><span>Career interests</span><input value={profile.careerInterests} onChange={(event) => setProfile({ ...profile, careerInterests: event.target.value })} placeholder="e.g. Frontend development, product design" /></label>
              {error && <p className="form-error" role="alert">{error}</p>}
              {saved && <p className="inline-notice" role="status">Profile updated.</p>}
              <div className="form-actions"><Button type="submit" disabled={saving}>{saved ? <Check size={15} /> : null}{saving ? "Saving…" : saved ? "Saved" : "Save profile"}</Button></div>
            </form>
          </Panel>
          <Panel title="Appearance" description="Your theme preference is stored on this device.">
            <div className="theme-options">
              <button type="button" className={`theme-option${theme === "light" ? " theme-option-selected" : ""}`} onClick={() => setTheme("light")}><span className="theme-preview theme-preview-light"><i /><i /><i /></span><span><strong>Light</strong><small>Bright and focused</small></span><span className="theme-radio">{theme === "light" && <span />}</span></button>
              <button type="button" className={`theme-option${theme === "dark" ? " theme-option-selected" : ""}`} onClick={() => setTheme("dark")}><span className="theme-preview theme-preview-dark"><i /><i /><i /></span><span><strong>Dark</strong><small>Easy on the eyes</small></span><span className="theme-radio">{theme === "dark" && <span />}</span></button>
            </div>
          </Panel>
        </div>
        <aside className="settings-aside">
          <Panel title="Account & privacy" description="Account data uses authenticated backend APIs.">
            <div className="account-info-row"><span className="account-info-icon"><UserRound size={16} /></span><div><strong>Authentication</strong><small>{user?.email || "Signed in"}</small></div><span className="connection-pill connected">Connected</span></div>
            <div className="account-info-row"><span className="account-info-icon"><Sun size={16} /></span><div><strong>Theme preference</strong><small>Saved on this device</small></div><span className="connection-pill connected">On</span></div>
          </Panel>
          <Panel title="CareerPilot" description="A focused home for your job search.">
            <p className="settings-product-copy">Organize role research, skill development, interview practice, and applications in one workspace.</p>
            <div className="settings-version">AI CareerPilot <span>Workspace</span></div>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
