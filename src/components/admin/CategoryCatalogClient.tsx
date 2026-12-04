"use client";

import { useState, useTransition } from "react";
import {
  createServiceCategory,
  toggleServiceCategoryStatus,
  updateServiceCategory,
} from "@/actions/admin-catalog-finance.actions";

export interface CategoryCatalogItem {
  id: string;
  name: string;
  description: string | null;
  iconName: string | null;
  isActive: boolean;
  servicesCount: number;
}

interface CategoryCatalogClientProps {
  categories: CategoryCatalogItem[];
}

export function CategoryCatalogClient({
  categories,
}: CategoryCatalogClientProps) {
  const [isPending, startTransition] = useTransition();

  // Formulario de creación
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newIconName, setNewIconName] = useState("");

  // Modal de edición
  const [editingCategory, setEditingCategory] =
    useState<CategoryCatalogItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editIconName, setEditIconName] = useState("");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await createServiceCategory({
        name: newName,
        description: newDescription,
        iconName: newIconName,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Could not create category.",
        });
        return;
      }

      setNewName("");
      setNewDescription("");
      setNewIconName("");
      setFeedback({
        type: "success",
        message: "Service category created and published.",
      });
    });
  };

  const openEditModal = (cat: CategoryCatalogItem) => {
    setEditingCategory(cat);
    setEditName(cat.name);
    setEditDescription(cat.description ?? "");
    setEditIconName(cat.iconName ?? "");
  };

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;

    setFeedback(null);
    startTransition(async () => {
      const res = await updateServiceCategory({
        categoryId: editingCategory.id,
        name: editName,
        description: editDescription,
        iconName: editIconName,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Could not update category.",
        });
        return;
      }

      setEditingCategory(null);
      setFeedback({
        type: "success",
        message: "Service category updated.",
      });
    });
  };

  const handleToggleStatus = (cat: CategoryCatalogItem) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleServiceCategoryStatus(cat.id);
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Could not change category status.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Category "${cat.name}" is now ${cat.isActive ? "Inactive" : "Active"}.`,
      });
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Encabezado */}
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-tx-black">
          Service Categories Catalog
        </h1>
        <p className="mt-1 text-sm text-tx-gray-dark">
          Create, edit, and enable or disable official service verticals
          available to Providers and Homeowners.
        </p>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-4 underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Formulario de Nueva Categoría */}
      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-2xl bg-white p-6 shadow-xs"
      >
        <h2 className="text-base font-extrabold text-tx-navy">
          Add New Service Category
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="catName"
              className="block text-xs font-bold text-tx-ink"
            >
              Category Name *
            </label>
            <input
              id="catName"
              type="text"
              required
              minLength={2}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Plumbing, Electrical, Landscaping"
              className="mt-1.5 w-full rounded-xl border border-tx-gray-light px-3.5 py-2 text-xs text-tx-black placeholder-tx-gray-muted focus:border-tx-sky focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="catIcon"
              className="block text-xs font-bold text-tx-ink"
            >
              Icon Key (optional)
            </label>
            <input
              id="catIcon"
              type="text"
              value={newIconName}
              onChange={(e) => setNewIconName(e.target.value)}
              placeholder="e.g., wrench, bolt, sparkles"
              className="mt-1.5 w-full rounded-xl border border-tx-gray-light px-3.5 py-2 text-xs text-tx-black placeholder-tx-gray-muted focus:border-tx-sky focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="catDescription"
              className="block text-xs font-bold text-tx-ink"
            >
              Short Description (optional)
            </label>
            <input
              id="catDescription"
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Residential pipe repairs, leaks, and installations"
              className="mt-1.5 w-full rounded-xl border border-tx-gray-light px-3.5 py-2 text-xs text-tx-black placeholder-tx-gray-muted focus:border-tx-sky focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending || newName.trim().length < 2}
            className="rounded-full bg-tx-navy px-6 py-2.5 text-xs font-bold text-white transition hover:bg-tx-ink disabled:opacity-45 cursor-pointer"
          >
            {isPending ? "Saving..." : "+ Create Category"}
          </button>
        </div>
      </form>

      {/* Tabla de Categorías */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-tx-canvas bg-tx-canvas/60 text-[11px] font-bold uppercase tracking-wider text-tx-gray-dark">
                <th className="px-5 py-3.5">Category</th>
                <th className="px-4 py-3.5">Description</th>
                <th className="px-4 py-3.5">Icon Key</th>
                <th className="px-4 py-3.5">Published Services</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-tx-canvas">
              {categories.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center text-sm font-semibold text-tx-gray-dark"
                  >
                    No service categories registered yet. Add the first one
                    above.
                  </td>
                </tr>
              ) : (
                categories.map((cat) => (
                  <tr key={cat.id} className="transition hover:bg-tx-canvas/35">
                    <td className="px-5 py-4 text-sm font-bold text-tx-black">
                      {cat.name}
                    </td>
                    <td className="max-w-xs px-4 py-4 text-xs text-tx-gray-dark">
                      {cat.description || "—"}
                    </td>
                    <td className="px-4 py-4 font-mono text-[11px] text-tx-navy">
                      {cat.iconName || "default"}
                    </td>
                    <td className="px-4 py-4 font-semibold text-tx-ink">
                      {cat.servicesCount} services
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                          cat.isActive
                            ? "border-emerald-200 bg-emerald-100 text-emerald-800"
                            : "border-neutral-300 bg-neutral-200 text-neutral-700"
                        }`}
                      >
                        {cat.isActive ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => openEditModal(cat)}
                          className="rounded-lg border border-tx-gray-light bg-white px-3 py-1 text-[11px] font-bold text-tx-navy transition hover:bg-tx-canvas disabled:opacity-50 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleStatus(cat)}
                          className={`rounded-lg px-3 py-1 text-[11px] font-bold text-white transition disabled:opacity-50 cursor-pointer ${
                            cat.isActive
                              ? "bg-amber-600 hover:bg-amber-700"
                              : "bg-emerald-600 hover:bg-emerald-700"
                          }`}
                        >
                          {cat.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Edición de Categoría */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleUpdate}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-extrabold text-tx-navy">
              Edit Service Category
            </h3>

            <div>
              <label className="block text-xs font-bold text-tx-ink">
                Category Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-tx-gray-light px-3.5 py-2 text-xs text-tx-black focus:border-tx-sky focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-tx-ink">
                Icon Key
              </label>
              <input
                type="text"
                value={editIconName}
                onChange={(e) => setEditIconName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-tx-gray-light px-3.5 py-2 text-xs text-tx-black focus:border-tx-sky focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-tx-ink">
                Description
              </label>
              <textarea
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-tx-gray-light p-3 text-xs text-tx-black focus:border-tx-sky focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="rounded-xl border border-tx-gray-light px-4 py-2 text-xs font-bold text-tx-ink hover:bg-tx-canvas cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || editName.trim().length < 2}
                className="rounded-xl bg-tx-navy px-5 py-2 text-xs font-bold text-white transition hover:bg-tx-ink disabled:opacity-50 cursor-pointer"
              >
                {isPending ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}