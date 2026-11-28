import { useState } from "react";
import { Compass, LockKeyhole, Mail } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "../components/common";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const location = useLocation();
  const [message, setMessage] = useState(location.state?.notice || "");
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    setMessage("");
    try {
      await login({ email: form.get("email"), password: form.get("password") });
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <main className="auth-page">
      <Link to="/" className="brand auth-brand"><span className="brand-mark"><Compass size={21} /></span><span className="brand-copy"><strong>careerpilot</strong><small>CAREER WORKSPACE</small></span></Link>
      <section className="auth-card"><p className="eyebrow">WELCOME BACK</p><h1>Sign in to your workspace</h1><p className="auth-description">Pick up where you left off in your career journey.</p>
        <form className="stack-form" onSubmit={submit}><label className="field"><span>Email address</span><div className="field-with-icon"><Mail size={16} /><input name="email" type="email" required placeholder="you@example.com" /></div></label><label className="field"><span>Password</span><div className="field-with-icon"><LockKeyhole size={16} /><input name="password" type="password" required minLength="8" placeholder="At least 8 characters" /></div></label><Button type="submit" disabled={submitting}>{submitting ? "Signing in…" : "Continue"}</Button></form>
        {message && <p className="auth-notice" role="status">{message}</p>}<p className="auth-switch">New to CareerPilot? <Link to="/register">Create an account</Link></p><p className="auth-demo-note">Live authentication · Backend connection required</p>
      </section>
    </main>
  );
}