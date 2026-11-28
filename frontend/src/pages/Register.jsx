import { useState } from "react";
import { Compass, LockKeyhole, Mail, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../components/common";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    setMessage("");
    try {
      await register({
        fullName: form.get("fullName"),
        email: form.get("email"),
        password: form.get("password"),
      });
      navigate("/");
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to create account. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <main className="auth-page">
      <Link to="/" className="brand auth-brand"><span className="brand-mark"><Compass size={21} /></span><span className="brand-copy"><strong>careerpilot</strong><small>CAREER WORKSPACE</small></span></Link>
      <section className="auth-card"><p className="eyebrow">GET STARTED</p><h1>Create your workspace</h1><p className="auth-description">One place to make your next career move more intentional.</p>
        <form className="stack-form" onSubmit={submit}><label className="field"><span>Full name</span><div className="field-with-icon"><UserRound size={16} /><input name="fullName" required placeholder="Your name" /></div></label><label className="field"><span>Email address</span><div className="field-with-icon"><Mail size={16} /><input name="email" type="email" required placeholder="you@example.com" /></div></label><label className="field"><span>Password</span><div className="field-with-icon"><LockKeyhole size={16} /><input name="password" type="password" required minLength="8" placeholder="At least 8 characters" /></div></label><Button type="submit" disabled={submitting}>{submitting ? "Creating account…" : "Create account"}</Button></form>
        {message && <p className="auth-notice" role="status">{message}</p>}<p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p><p className="auth-demo-note">Live authentication · Backend connection required</p>
      </section>
    </main>
  );
}