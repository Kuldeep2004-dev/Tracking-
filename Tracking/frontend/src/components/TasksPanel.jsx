// frontend/src/components/TasksPanel.jsx
import React, { useState, useEffect } from "react";
import { getTasks, createTask, updateTask, deleteTask } from "../api";
import useWebSocket from "../hooks/useWebSocket";

export default function TasksPanel({ user, live = true, onTaskSelect }) {
  const [tasks, setTasks] = useState([]);

  useEffect(() => {
    getTasks().then(setTasks).catch(console.error);
  }, []);

  useWebSocket((msg) => {
    if (!live) return;
    const { type, payload } = msg;
    if (type === "task:new") setTasks((prev) => [payload, ...prev]);
    if (type === "task:update")
      setTasks((prev) => prev.map((t) => (t.id === payload.id ? payload : t)));
    if (type === "task:delete")
      setTasks((prev) => prev.filter((t) => t.id !== payload.id));
  });

  const handleStatusChange = async (taskId, status) => {
    try {
      await updateTask(taskId, { status });
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status } : t))
      );
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (taskId) => {
    if (!window.confirm("Delete this task?")) return;
    try {
      await deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="bg-[#111827] text-[#e2e8f0] p-4 rounded shadow-md">
      <div className="flex justify-between items-center mb-3">
        <h2 className="text-lg font-bold">Tasks</h2>
        {["admin", "manager"].includes(user?.role) && (
          <button className="bg-blue-600 px-3 py-1 rounded text-sm">
            + New Task
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-[#1f2937]">
            <tr>
              <th className="px-3 py-2 text-left">Title</th>
              <th className="px-3 py-2 text-left">Assignee</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-left">Priority</th>
              <th className="px-3 py-2 text-left">Due Date</th>
              <th className="px-3 py-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr
                key={task.id}
                className="border-b border-gray-700 hover:bg-[#1f2937]"
              >
                <td className="px-3 py-2">{task.title}</td>
                <td className="px-3 py-2">{task.assigneeName}</td>
                <td className="px-3 py-2">
                  <span
                    className={`px-2 py-1 rounded text-xs ${
                      task.status === "done"
                        ? "bg-green-600"
                        : task.status === "in-progress"
                        ? "bg-yellow-500"
                        : task.status === "assigned"
                        ? "bg-blue-500"
                        : "bg-red-600"
                    }`}
                  >
                    {task.status}
                  </span>
                </td>
                <td className="px-3 py-2">{task.priority}</td>
                <td className="px-3 py-2">
                  {task.dueDate && new Date(task.dueDate).toLocaleDateString()}
                </td>
                <td className="px-3 py-2 flex gap-2">
                  {onTaskSelect && (
                    <button
                      onClick={() => onTaskSelect(task)}
                      className="bg-gray-600 px-2 py-1 rounded text-xs"
                    >
                      View
                    </button>
                  )}
                  {["admin", "manager"].includes(user?.role) && (
                    <>
                      <button className="bg-yellow-600 px-2 py-1 rounded text-xs">
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(task.id)}
                        className="bg-red-600 px-2 py-1 rounded text-xs"
                      >
                        Delete
                      </button>
                    </>
                  )}
                  {user?.role === "staff" && task.assigneeId === user?.id && (
                    <select
                      value={task.status}
                      onChange={(e) =>
                        handleStatusChange(task.id, e.target.value)
                      }
                      className="bg-gray-700 text-white text-xs rounded"
                    >
                      <option value="assigned">Assigned</option>
                      <option value="in-progress">In Progress</option>
                      <option value="done">Done</option>
                    </select>
                  )}
                </td>
              </tr>
            ))}
            {tasks.length === 0 && (
              <tr>
                <td
                  colSpan="6"
                  className="px-3 py-4 text-center text-gray-400"
                >
                  No tasks found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
