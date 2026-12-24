"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Sparkles } from "lucide-react";
import AiTaskComposer from "@/app/components/AiTaskComposer";
import TasksList from "@/app/components/TasksList";
import TasksDetail from "@/app/components/TasksDetail";
import { Btn, ErrorBanner, LoadingState, PageHeader } from "@/app/components/kit";
import { db } from "@/lib/db";
import { cached, remember } from "@/lib/listCache";
import { loadTasks, rowToTask } from "@/lib/lists";
import type { Priority, Task } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function TasksPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>(() => cached("tasks") ?? []);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(() => cached("tasks")?.[0]?.id ?? null);
  const [showDetailMobile, setShowDetailMobile] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPriority, setFilterPriority] = useState<"all" | Priority>("all");
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(() => !cached("tasks"));
  const [revision, setRevision] = useState(0);
  const editing = useRef(false);
  useEffect(() => { editing.current = isEditing; }, [isEditing]);
  const [isAdding, setIsAdding] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function init() {
      const wanted = new URLSearchParams(window.location.search).get("open");
      const known = cached("tasks")?.some((x) => x.id === wanted);
      if (known) { setSelectedTaskId(wanted); setShowDetailMobile(true); }

      const { data: { session } } = await db.auth.getSession();
      if (!session) { router.push("/Login"); return; }

      const { data, error, stale } = await loadTasks();
      if (!active) return;
      if (error) {
        setDbError(error.message);
      } else if (data && !(cached("tasks") && (stale || editing.current))) {
        setTasks(data);
        const target = known ? undefined : data.find((x) => x.id === wanted);
        setSelectedTaskId((cur) => target?.id ?? (data.some((x) => x.id === cur) ? cur : data[0]?.id ?? null));
        if (target) setShowDetailMobile(true);
        setRevision((r) => r + 1);
        remember("tasks", data);
      }
      setLoading(false);
    }
    init();
    return () => { active = false; };
  }, [router]);

  useEffect(() => { if (!loading) remember("tasks", tasks); }, [loading, tasks]);

  const selectedTask = tasks.find((t) => t.id === selectedTaskId) ?? null;
  const openCount = tasks.filter((t) => !t.completed).length;

  const selectTask = (id: string) => {
    setSelectedTaskId(id);
    setIsEditing(false);
    setShowDetailMobile(true);
  };

  const handleAddTask = async () => {
    if (isAdding) return;
    setIsAdding(true);
    const { data: { session } } = await db.auth.getSession();
    if (!session) { setDbError("No session — please log in again."); setIsAdding(false); return; }

    const dueDate = new Date(Date.now() + 86400000).toISOString().split("T")[0];
    const { data, error } = await db
      .from("tasks")
      .insert({
        user_id: session.user.id,
        title: "New task",
        description: "",
        priority: "medium",
        due_date: dueDate,
        completed: false,
      })
      .select()
      .single();

    if (error) {
      setDbError(`Couldn't create task: ${error.message}`);
    } else if (data) {
      const newTask = rowToTask(data);
      setTasks((prev) => [newTask, ...prev]);
      setSelectedTaskId(newTask.id);
      setIsEditing(true);
      setShowDetailMobile(true);
    }
    setIsAdding(false);
  };

  const handleDeleteTask = async (id: string) => {
    if (!window.confirm("Delete this task? This cannot be undone.")) return;
    const { error } = await db.from("tasks").delete().eq("id", id);
    if (error) { setDbError(`Couldn't delete: ${error.message}`); return; }
    const remaining = tasks.filter((t) => t.id !== id);
    setTasks(remaining);
    if (selectedTaskId === id) {
      setSelectedTaskId(remaining[0]?.id ?? null);
      setShowDetailMobile(false);
    }
    setIsEditing(false);
  };

  const handleSaveTask = async (updated: Task) => {
    setIsSaving(true);
    const { error } = await db
      .from("tasks")
      .update({
        title: updated.title,
        description: updated.description,
        priority: updated.priority,
        due_date: updated.dueDate,
        due_time: updated.dueTime ?? null,
      })
      .eq("id", updated.id);

    if (error) {
      setDbError(`Couldn't save: ${error.message}`);
    } else {
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setIsEditing(false);
    }
    setIsSaving(false);
  };

  const handleToggleComplete = async (id: string) => {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;
    // optimistic update, rolled back on failure
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)));
    const { error } = await db.from("tasks").update({ completed: !task.completed }).eq("id", id);
    if (error) {
      setTasks((prev) => prev.map((t) => (t.id === id ? task : t)));
      setDbError(`Couldn't update: ${error.message}`);
    }
  };

  if (loading) return <LoadingState label="Loading tasks…" />;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Tasks"
        description={`${openCount} open · ${tasks.length - openCount} completed`}
        actions={
          <>
            <Btn variant="soft" onClick={() => setAiOpen(true)}>
              <Sparkles /> Add with AI
            </Btn>
            <Btn variant="primary" onClick={handleAddTask} disabled={isAdding}>
              <Plus /> {isAdding ? "Creating…" : "New task"}
            </Btn>
          </>
        }
        className={cn(showDetailMobile && "max-md:hidden")}
      />
      {dbError && <ErrorBanner message={dbError} onClose={() => setDbError(null)} />}
      <AiTaskComposer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        onCreated={(rows) => {
          const created = rows.map(rowToTask);
          setTasks((prev) => [...created, ...prev]);
          if (created[0]) {
            setSelectedTaskId(created[0].id);
            setShowDetailMobile(true);
          }
        }}
      />

      <div className="flex min-h-0 flex-1">
        <div className={cn("w-full shrink-0 border-line md:w-80 md:border-r", showDetailMobile && "max-md:hidden")}>
          <TasksList
            tasks={tasks}
            selectedTaskId={selectedTaskId}
            onSelectTask={selectTask}
            onAddTask={handleAddTask}
            onToggleComplete={handleToggleComplete}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            filterPriority={filterPriority}
            onFilterChange={setFilterPriority}
          />
        </div>
        <div className={cn("min-w-0 flex-1", !showDetailMobile && "max-md:hidden")}>
          <TasksDetail
            key={`${selectedTask?.id ?? "empty"}-${revision}`}
            task={selectedTask}
            onDelete={handleDeleteTask}
            onBack={() => setShowDetailMobile(false)}
            isEditing={isEditing}
            onEditToggle={() => setIsEditing((e) => !e)}
            onToggleComplete={handleToggleComplete}
            onSave={handleSaveTask}
            isSaving={isSaving}
          />
        </div>
      </div>
    </div>
  );
}
