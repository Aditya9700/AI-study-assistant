import { createFileRoute } from "@tanstack/react-router";
import React, { useEffect, useState } from "react";
import { Moon, Sun, Bell, User, Save } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";

export const Route = createFileRoute("/dashboard/settings")({
  head: () => ({ meta: [{ title: "Settings — AI Study Assistant" }] }),

  component: SettingsPage,
});

function SettingsPage() {
  const [dark, setDark] = useState(true);
  const [notifs, setNotifs] = useState(true);

  const { user, updateProfile } = useAuth();
  const [name, setName] = useState("");
  const [university, setUniversity] = useState("");
  const [major, setMajor] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const stored = typeof window !== "undefined" ? localStorage.getItem("theme") : null;
    if (stored === "light") setDark(false);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("light", !dark);
    document.documentElement.classList.toggle("dark", dark);
    try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch {}
  }, [dark]);

  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setUniversity(user.university || "");
      setMajor(user.major || "");
    } else {
      setName("Alex Johnson");
      setUniversity("State University");
      setMajor("Computer Science");
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      if (!user) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        setMessage({ type: "success", text: "Profile updated locally (Guest Mode)!" });
      } else {
        await updateProfile(name, university, major);
        setMessage({ type: "success", text: "Profile updated successfully!" });
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.response?.data?.error || "Failed to update profile." });
    } finally {
      setSaving(false);
    }
  };


  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="mt-1 text-muted-foreground">Manage your account and preferences.</p>
      </div>

      <Section title="Appearance" icon={dark ? Moon : Sun}>
        <Row
          label="Dark mode"
          description="Switch between dark and light themes."
          control={
            <button
              onClick={() => setDark((d) => !d)}
              className={`relative h-6 w-11 rounded-full transition ${dark ? "bg-gradient-primary" : "bg-muted"}`}
              aria-pressed={dark}
            >
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-background transition ${dark ? "left-5" : "left-0.5"}`} />
            </button>
          }
        />
      </Section>

      <Section title="Notifications" icon={Bell}>
        <Row
          label="Study reminders"
          description="Get gentle nudges when it's time to review."
          control={
            <button
              onClick={() => setNotifs((n) => !n)}
              className={`relative h-6 w-11 rounded-full transition ${notifs ? "bg-gradient-primary" : "bg-muted"}`}
              aria-pressed={notifs}
            >
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-background transition ${notifs ? "left-5" : "left-0.5"}`} />
            </button>
          }
        />
      </Section>

      <Section title="Account" icon={User}>
        <form onSubmit={handleSave} className="space-y-4">
          {message && (
            <div className={`rounded-lg p-3 text-xs ${message.type === "success" ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
              {message.text}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={saving}
              required
            />
            <Field
              label="Email"
              value={user?.email || ""}
              disabled
              readOnly
            />
            <Field
              label="University"
              value={university}
              onChange={(e) => setUniversity(e.target.value)}
              disabled={saving}
            />
            <Field
              label="Major"
              value={major}
              onChange={(e) => setMajor(e.target.value)}
              disabled={saving}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-glow hover:opacity-90 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save changes"}
          </button>
        </form>
      </Section>
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: typeof User; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent">
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <h2 className="font-semibold">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Row({ label, description, control }: { label: string; description: string; control: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {control}
    </div>
  );
}

function Field({
  label,
  ...props
}: {
  label: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      <input
        className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 disabled:opacity-50"
        {...props}
      />
    </label>
  );
}

