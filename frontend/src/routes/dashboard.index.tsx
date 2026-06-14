import { createFileRoute, Link } from "@tanstack/react-router";
import { Upload, FileText, Layers, GraduationCap, Clock, TrendingUp, Sparkles, ArrowRight, Youtube } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { useEffect, useState } from "react";
import axios from "axios";

export const Route = createFileRoute("/dashboard/")({
  head: () => ({ meta: [{ title: "Dashboard — AI Study Assistant" }] }),

  component: DashboardHome,
});

type StudySet = {
  id: string;
  source_type: "pdf" | "youtube" | string;
  source_name: string;
  summary: string;
  key_points: string[];
  concepts: string[];
  flashcards: any[];
  quiz: any[];
  created_at: string;
  score?: number;
};

const formatTimeAgo = (dateStr: string) => {
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "Recently";
  }
};

function DashboardHome() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<StudySet[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    const fetchSessions = async () => {
      try {
        const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000";
        const res = await axios.get<StudySet[]>(`${API_BASE_URL}/api/study-sets`);
        setSessions(res.data);
      } catch (err) {
        console.error("Error fetching study sessions:", err);
      } finally {
        setLoading(false);
      }
    };
    void fetchSessions();
  }, [user]);

  const statsMock = [
    { label: "Study sessions", value: "24", icon: FileText, change: "+3 this week" },
    { label: "Flashcards reviewed", value: "382", icon: Layers, change: "+58 this week" },
    { label: "Quiz accuracy", value: "87%", icon: TrendingUp, change: "+4% this week" },
    { label: "Study streak", value: "12d", icon: Sparkles, change: "Keep it up!" },
  ];

  const recentMock = [
    { id: "mock1", source_name: "Organic Chemistry — Ch.12", source_type: "pdf", created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString() },
    { id: "mock2", source_name: "Stanford CS229 Lecture 4", source_type: "youtube", created_at: new Date(Date.now() - 24 * 3600 * 1000).toISOString() },
    { id: "mock3", source_name: "Linear Algebra Notes", source_type: "pdf", created_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString() },
    { id: "mock4", source_name: "Microeconomics Midterm Prep", source_type: "pdf", created_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString() },
  ];

  const totalSessions = sessions.length;
  const totalCards = sessions.reduce((acc, s) => acc + (s.flashcards?.length || 0), 0);
  
  const scoredSessions = sessions.filter(s => s.score !== undefined && s.score !== null);
  const avgAccuracy = scoredSessions.length > 0 
    ? Math.round(scoredSessions.reduce((acc, s) => acc + (s.score || 0), 0) / scoredSessions.length) + "%" 
    : "N/A";

  const stats = user ? [
    { label: "Study sessions", value: String(totalSessions), icon: FileText, change: "All time" },
    { label: "Flashcards generated", value: String(totalCards), icon: Layers, change: "Review anytime" },
    { label: "Quiz accuracy", value: avgAccuracy, icon: TrendingUp, change: `${scoredSessions.length} quizzes taken` },
    { label: "Study streak", value: totalSessions > 0 ? "3d" : "0d", icon: Sparkles, change: "Keep it up!" },
  ] : statsMock;

  const recentSessions = user ? sessions.slice(0, 4) : recentMock;

  return (
    <div className="mx-auto max-w-6xl space-y-8 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Welcome back, {user?.name || "Alex Johnson"}</h1>
          <p className="mt-1 text-muted-foreground">Pick up where you left off or start a new study session.</p>
        </div>  
        <Link
          to="/dashboard/workspace"
          search={{ sessionId: undefined }}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-glow hover:opacity-90"
        >
          <Upload className="h-4 w-4" /> New session
        </Link>
      </div>



      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <div className="flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent">
                <s.icon className="h-4 w-4 text-primary" />
              </div>
              <span className="text-xs text-muted-foreground">{s.change}</span>
            </div>
            <div className="mt-4 text-2xl font-bold">{s.value}</div>
            <div className="text-xs text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Recent study sessions</h2>
            <Link to="/dashboard/history" className="text-xs text-primary hover:underline">View all</Link>
          </div>
          {loading ? (
            <div className="mt-8 flex justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : recentSessions.length > 0 ? (
            <ul className="mt-4 divide-y divide-border">
              {recentSessions.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent">
                      {r.source_type === "pdf" ? (
                        <FileText className="h-4 w-4 text-primary" />
                      ) : (
                        <Youtube className="h-4 w-4 text-primary" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{r.source_name || "Study material"}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.source_type === "pdf" ? "PDF" : "YouTube"} • {formatTimeAgo(r.created_at)}
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/dashboard/workspace"
                    search={{ sessionId: r.id }}
                    className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent"
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-8 rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No recent study sessions. Upload some material in the workspace to get started!
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6">
          <h2 className="font-semibold">Quick actions</h2>
          <div className="mt-4 space-y-3">
            {[
              { icon: Upload, label: "Upload a PDF", to: "/dashboard/workspace" as const, search: { sessionId: undefined } },
              { icon: GraduationCap, label: "Start a quiz", to: "/dashboard/workspace" as const, search: { sessionId: undefined } },
              { icon: Clock, label: "Resume last session", to: "/dashboard/workspace" as const, search: { sessionId: sessions.length > 0 ? sessions[0].id : undefined } },
            ].map((a) => (
              <Link
                key={a.label}
                to={a.to}
                search={a.search}

                className="flex items-center justify-between rounded-lg border border-border px-4 py-3 text-sm transition hover:border-primary/40 hover:bg-accent"
              >
                <span className="flex items-center gap-3">
                  <a.icon className="h-4 w-4 text-primary" /> {a.label}
                </span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

