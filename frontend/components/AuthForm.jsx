import { useState, useEffect } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
  Check,
  ArrowUpRight,
  MousePointer2,
} from "lucide-react";
import * as auth from "../services/auth";
import Brand from "./Brand";

function Preview() {
  return (
    <aside className="preview" aria-hidden="true">
      <div className="art">
        <div className="demo">
          <div className="row">
            <b>Studio board</b>
            <span className="avatars">AM</span>
          </div>
          <div className="lanes">
            {["To do", "In progress", "Done"].map((name, i) => (
              <div key={name}>
                <small>
                  <i />
                  {name}
                </small>
                {[
                  ["Moodboard", "Brand guide"],
                  ["Landing page", "Mobile layout"],
                  ["Wireframes", "Copy review"],
                ][i].map((title, j) => (
                  <div className="sample" key={title}>
                    <em />
                    {title}
                    {i === 0 && j === 0 && <div className="swatch" />}
                    <footer>
                      {i === 2 ? (
                        <Check size={14} />
                      ) : (
                        <ArrowUpRight size={14} />
                      )}
                    </footer>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="pointer">
          <MousePointer2 fill="currentColor" /> Alex
        </div>
      </div>
      <div className="caption">
        Everything in its place<span>.</span>
      </div>
      <p>Plan your projects, move tasks, and see what’s next.</p>
    </aside>
  );
}
export default function AuthForm() {
  const [signup, setSignup] = useState(false),
    [challenge, setChallenge] = useState(null),
    [show, setShow] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!challenge) return;
    const timer = setInterval(
      () => setSeconds((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, [challenge]);
  async function submit(event, again = false) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const fields = Object.fromEntries(
        new FormData(event.currentTarget.form || event.currentTarget),
      );
      if (challenge && !again) {
        await auth.verify(challenge.id, fields.otp);
        location.reload();
        return;
      }
      const result = again
        ? await auth.resend(challenge.id)
        : await (signup ? auth.register : auth.login)(fields);
      setChallenge({
        id: result.challengeId,
        email: challenge?.email || fields.email,
      });
      setSeconds(60);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <section className="entry">
        <Brand />
        <form key={challenge?.id || String(signup)} onSubmit={submit}>
          <h1>
            {challenge
              ? "Check your inbox"
              : signup
                ? "Create your account"
                : "Welcome back"}
          </h1>
          <p>
            {challenge
              ? "Enter the 6-digit code sent to " +
                challenge.email +
                ". It expires in 5 minutes."
              : signup
                ? "Set up your Folio workspace."
                : "Sign in to your Folio workspace."}
          </p>
          {challenge ? (
            <label>
              Verification code
              <input
                className="otp"
                name="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoFocus
              />
            </label>
          ) : (
            <>
              {signup && (
                <label>
                  Full name
                  <div className="field">
                    <UserRound />
                    <input
                      required
                      maxLength={100}
                      placeholder="Your name"
                      name="name"
                      autoComplete="name"
                    />
                  </div>
                </label>
              )}
              <label>
                Email address
                <div className="field">
                  <Mail />
                  <input
                    required
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    name="email"
                  />
                </div>
              </label>
              <label>
                Password
                <div className="field">
                  <LockKeyhole />
                  <input
                    required
                    type={show ? "text" : "password"}
                    autoComplete={signup ? "new-password" : "current-password"}
                    name="password"
                    minLength={signup ? 8 : 1}
                    placeholder={
                      signup ? "At least 8 characters" : "Enter your password"
                    }
                  />
                  <button
                    type="button"
                    aria-label={show ? "Hide password" : "Show password"}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary wide" disabled={busy}>
            {busy
              ? "Please wait…"
              : challenge
                ? "Verify code"
                : signup
                  ? "Create account"
                  : "Sign in"}
            <ArrowRight size={18} />
          </button>
          {challenge && (
            <button
              className="wide"
              type="button"
              disabled={busy || seconds > 0}
              onClick={(e) => submit(e, true)}
            >
              Resend code {seconds > 0 && "in " + seconds + "s"}
            </button>
          )}
          <div className="switch">
            {!challenge &&
              (signup ? "Already have an account?" : "New to Folio?")}{" "}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSignup(challenge ? false : !signup);
                setChallenge(null);
                setError("");
                setShow(false);
              }}
            >
              {challenge
                ? "Back to sign in"
                : signup
                  ? "Sign in"
                  : "Create account"}
            </button>
          </div>
        </form>
        <small className="foot">
          <LockKeyhole size={14} /> Secured with email verification
        </small>
      </section>
      <Preview />
    </main>
  );
}
