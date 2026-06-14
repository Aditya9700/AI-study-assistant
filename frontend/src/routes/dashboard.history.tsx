import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FileText, Youtube, Search, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import axios from "axios";

export const Route = createFileRoute("/dashboard/history")({
  head: () => ({ meta: [{ title: "History — AI Study Assistant" }] }),

  component: HistoryPage,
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

const allMock: StudySet[] = [
  { id: "mock1", source_name: "Organic Chemistry — Ch.12", source_type: "pdf", created_at: "2026-05-09T10:00:00Z", flashcards: new Array(24), quiz: [], key_points: [], concepts: [], summary: "", score: 92 },
  { id: "mock2", source_name: "Stanford CS229 Lecture 4", source_type: "youtube", created_at: "2026-05-08T10:00:00Z", flashcards: new Array(18), quiz: [], key_points: [], concepts: [], summary: "", score: 84 },
  { id: "mock3", source_name: "Linear Algebra — Eigenvectors", source_type: "pdf", created_at: "2026-05-06T10:00:00Z", flashcards: new Array(30), quiz: [], key_points: [], concepts: [], summary: "", score: 88 },
  { id: "mock4", source_name: "Microeconomics Midterm Prep", source_type: "pdf", created_at: "2026-05-04T10:00:00Z", flashcards: new Array(42), quiz: [], key_points: [], concepts: [], summary: "", score: 75 },
  { id: "mock5", source_name: "MIT 6.006 Algorithms", source_type: "youtube", created_at: "2026-04-28T10:00:00Z", flashcards: new Array(22), quiz: [], key_points: [], concepts: [], summary: "", score: 91 },
  { id: "mock6", source_name: "World History — WWII Causes", source_type: "pdf", created_at: "2026-04-22T10:00:00Z", flashcards: new Array(16), quiz: [], key_points: [], concepts: [], summary: "", score: 80 },
];

function HistoryPage() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<StudySet[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "PDF" | "YouTube">("all");

  const fetchSessions = async () => {
    try {
      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000";
      const res = await axios.get<StudySet[]>(`${API_BASE_URL}/api/study-sets`);
      setSessions(res.data);
    } catch (err) {
      console.error("Error fetching study sets:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setSessions(allMock);
      setLoading(false);
    } else {
      void fetchSessions();
    }
  }, [user]);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this study session?")) return;
    
    if (!user) {
      // Local delete for guest
      setSessions(sessions.filter((s) => s.id !== id));
      return;
    }

    try {
      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000";
      await axios.delete(`${API_BASE_URL}/api/study-sets/${id}`);
      setSessions(sessions.filter((s) => s.id !== id));
    } catch (err) {
      console.error("Error deleting session:", err);
    }
  };


  const filteredItems = sessions.filter((x) => {
    const matchesType =
      filter === "all" ||
      (filter === "PDF" && x.source_type === "pdf") ||
      (filter === "YouTube" && x.source_type === "youtube");
    const matchesQuery = (x.source_name || "").toLowerCase().includes(q.toLowerCase());
    return matchesType && matchesQuery;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold">History</h1>
        <p className="mt-1 text-muted-foreground">Browse and reopen your previous study sessions.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search sessions…"
            className="w-full rounded-lg border border-border bg-input py-2 pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <div className="flex gap-1 rounded-lg border border-border bg-card p-1">
          {(["all", "PDF", "YouTube"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-md px-3 py-1.5 text-xs ${filter === f ? "bg-gradient-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {f === "all" ? "All" : f}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((it) => (
            <div key={it.id} className="relative group rounded-2xl border border-border bg-card p-5 transition hover:border-primary/40 hover:shadow-glow">
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent">
                  {it.source_type === "pdf" ? (
                    <FileText className="h-4 w-4 text-primary" />
                  ) : (
                    <Youtube className="h-4 w-4 text-primary" />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {new Date(it.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                  </span>
                  <button
                    onClick={(e) => handleDelete(e, it.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-destructive transition duration-150 cursor-pointer"
                    title="Delete session"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <h3 className="mt-4 line-clamp-2 font-semibold min-h-12" title={it.source_name}>
                {it.source_name || "Study material"}
              </h3>
              <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                <span>{it.flashcards?.length || 0} cards</span>
                {it.score !== undefined && it.score !== null ? (
                  <span className="text-success">Score {it.score}%</span>
                ) : (
                  <span className="text-muted-foreground">No quiz score</span>
                )}
              </div>
              <Link
                to="/dashboard/workspace"
                search={{ sessionId: it.id }}
                className="mt-4 block w-full rounded-lg border border-border py-2 text-center text-xs hover:bg-accent"
              >
                Open session
              </Link>
            </div>
          ))}
          {filteredItems.length === 0 && (
            <p className="col-span-full rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
              No sessions match your filters.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

