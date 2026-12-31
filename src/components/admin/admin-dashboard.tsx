"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { ExperienceItem, Project, SocialLink, StorageMode } from "@/types";
import {
  adminSaveProject,
  adminDeleteProject,
  adminSaveLink,
  adminDeleteLink,
  adminSaveExperience,
  adminDeleteExperience,
} from "@/app/admin/actions";
import { ProjectImagesUploader } from "@/components/admin/project-images-uploader";
import {
  Plus,
  Trash2,
  Edit3,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  LogOut,
  FolderKanban,
  Briefcase,
  Building2,
  Calendar,
  MapPin,
  Save,
  X,
  Sparkles,
  Database,
  Loader2,
} from "lucide-react";

interface AdminDashboardProps {
  initialProjects: Project[];
  initialLinks: SocialLink[];
  initialExperiences: ExperienceItem[];
  storageMode: StorageMode;
}

function parseCommaList(input: string): string[] {
  return input
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function AdminDashboard({
  initialProjects,
  initialLinks,
  initialExperiences,
  storageMode,
}: AdminDashboardProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "projects" | "experience" | "links" | "docs"
  >("projects");
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [links, setLinks] = useState<SocialLink[]>(initialLinks);
  const [experiences, setExperiences] =
    useState<ExperienceItem[]>(initialExperiences);

  const [message, setMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);
  const { signOut } = useClerk();

  // Editing Project Modal State
  const [editingProject, setEditingProject] = useState<Partial<Project> | null>(
    null
  );
  const [tagsInput, setTagsInput] = useState("");
  const [technologiesInput, setTechnologiesInput] = useState("");
  const [editingImages, setEditingImages] = useState<string[]>([]);
  const [sessionUploadedUrls, setSessionUploadedUrls] = useState<string[]>([]);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [projectModalError, setProjectModalError] = useState<string | null>(
    null
  );
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(
    null
  );

  // Editing Link Modal State
  const [editingLink, setEditingLink] = useState<Partial<SocialLink> | null>(
    null
  );
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isSavingLink, setIsSavingLink] = useState(false);
  const [linkModalError, setLinkModalError] = useState<string | null>(null);
  const [deletingLinkId, setDeletingLinkId] = useState<string | null>(null);

  // Editing Experience Modal State
  const [editingExperience, setEditingExperience] =
    useState<Partial<ExperienceItem> | null>(null);
  const [expAchievementsInput, setExpAchievementsInput] = useState("");
  const [expTechnologiesInput, setExpTechnologiesInput] = useState("");
  const [isExperienceModalOpen, setIsExperienceModalOpen] = useState(false);
  const [isSavingExperience, setIsSavingExperience] = useState(false);
  const [experienceModalError, setExperienceModalError] = useState<
    string | null
  >(null);
  const [deletingExperienceId, setDeletingExperienceId] = useState<
    string | null
  >(null);

  const showToast = (text: string, type: "success" | "error") => {
    setMessage({ text, type });
    setTimeout(() => {
      setMessage((current) => (current?.text === text ? null : current));
    }, 5000);
  };

  const cleanupSessionUploads = (urlsToDelete: string[]) => {
    for (const url of urlsToDelete) {
      if (!url.startsWith("/api/images/")) continue;
      const id = url.slice("/api/images/".length).split(/[?#]/)[0];
      if (!id) continue;
      void fetch(`/api/admin/images?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      }).catch(() => {});
    }
  };

  const handleCloseProjectModal = () => {
    if (sessionUploadedUrls.length > 0) {
      cleanupSessionUploads(sessionUploadedUrls);
      setSessionUploadedUrls([]);
    }
    setIsProjectModalOpen(false);
  };

  // Open Create Project
  const handleOpenCreateProject = () => {
    setProjectModalError(null);
    setSessionUploadedUrls([]);
    setEditingProject({
      title: "",
      subtitle: "",
      slug: "",
      description: "",
      longDescription: "",
      category: "Full Stack",
      tags: [],
      technologies: [],
      featured: true,
      githubUrl: "",
      liveUrl: "",
      role: "Desarrollador Full Stack",
      timeline: "2026",
      architecture: [
        "Arquitectura modular desacoplada.",
        "Manejo de estado reactivo y Server Actions.",
      ],
      challenges: [
        {
          title: "Desafío técnico principal",
          solution: "Solución implementada.",
        },
      ],
      features: [
        "Interfaz adaptativa y accesible.",
        "Validación de datos de entrada.",
      ],
      image: "/projects/default.webp",
      images: [],
      order: projects.length + 1,
    });
    setTagsInput("");
    setTechnologiesInput("");
    setEditingImages([]);
    setIsProjectModalOpen(true);
  };

  // Open Edit Project
  const handleOpenEditProject = (p: Project) => {
    setProjectModalError(null);
    setSessionUploadedUrls([]);
    setEditingProject({ ...p });
    setTagsInput((p.tags ?? []).join(", "));
    setTechnologiesInput((p.technologies ?? []).join(", "));
    const initialGallery =
      p.images && p.images.length > 0
        ? p.images
        : p.image && p.image !== "/projects/default.webp"
          ? [p.image]
          : [];
    setEditingImages(initialGallery);
    setIsProjectModalOpen(true);
  };

  // Save Project
  const handleSaveProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject || !editingProject.title?.trim() || isSavingProject) {
      return;
    }

    setIsSavingProject(true);
    setProjectModalError(null);

    try {
      const cleanedImages = editingImages.map((u) => u.trim()).filter(Boolean);
      const payload = {
        ...editingProject,
        title: editingProject.title.trim(),
        order: Math.max(
          1,
          Math.floor(Number(editingProject.order) || projects.length + 1)
        ),
        tags: parseCommaList(tagsInput),
        technologies: parseCommaList(technologiesInput),
        images: cleanedImages.length > 0 ? cleanedImages : undefined,
        image: cleanedImages[0] || "/projects/default.webp",
      };

      const res = await adminSaveProject(payload as Omit<Project, "id"> & { id?: string });
      if (res.success && res.project) {
        // Delete any images uploaded during this modal session that were removed before saving
        const unusedSessionUploads = sessionUploadedUrls.filter(
          (url) => !cleanedImages.includes(url)
        );
        if (unusedSessionUploads.length > 0) {
          cleanupSessionUploads(unusedSessionUploads);
        }
        setSessionUploadedUrls([]);

        setProjects((prev) => {
          const idx = prev.findIndex((p) => p.id === res.project!.id);
          const next =
            idx >= 0
              ? prev.map((item, i) => (i === idx ? res.project! : item))
              : [...prev, res.project!];
          return [...next].sort((a, b) => a.order - b.order);
        });
        setIsProjectModalOpen(false);
        showToast("¡Proyecto guardado exitosamente!", "success");
        router.refresh();
      } else {
        const errText = res.error || "Error al guardar el proyecto.";
        setProjectModalError(errText);
        showToast(errText, "error");
      }
    } catch (error) {
      const errText =
        error instanceof Error
          ? error.message
          : "Error inesperado al guardar el proyecto.";
      setProjectModalError(errText);
      showToast(errText, "error");
    } finally {
      setIsSavingProject(false);
    }
  };

  // Delete Project
  const handleDeleteProject = async (id: string, title: string) => {
    if (deletingProjectId) return;
    if (
      !confirm(`¿Estás seguro de que deseas eliminar el proyecto "${title}"?`)
    ) {
      return;
    }

    setDeletingProjectId(id);
    try {
      const res = await adminDeleteProject(id);
      if (res.success) {
        setProjects((prev) => prev.filter((p) => p.id !== id));
        showToast("Proyecto eliminado correctamente.", "success");
        router.refresh();
      } else {
        showToast(res.error || "No se pudo eliminar el proyecto.", "error");
      }
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Error inesperado al eliminar el proyecto.",
        "error"
      );
    } finally {
      setDeletingProjectId(null);
    }
  };

  // Open Create Link
  const handleOpenCreateLink = () => {
    setLinkModalError(null);
    setEditingLink({
      name: "",
      url: "",
      icon: "globe",
      highlight: false,
    });
    setIsLinkModalOpen(true);
  };

  // Save Link
  const handleSaveLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLink || !editingLink.name?.trim() || !editingLink.url?.trim() || isSavingLink) {
      return;
    }

    setIsSavingLink(true);
    setLinkModalError(null);

    try {
      const res = await adminSaveLink({
        ...editingLink,
        name: editingLink.name.trim(),
        url: editingLink.url.trim(),
      } as Omit<SocialLink, "id"> & { id?: string });

      if (res.success && res.link) {
        setLinks((prev) => {
          const idx = prev.findIndex((l) => l.id === res.link!.id);
          if (idx >= 0) {
            const updated = [...prev];
            updated[idx] = res.link!;
            return updated;
          }
          return [...prev, res.link!];
        });
        setIsLinkModalOpen(false);
        showToast("Enlace guardado exitosamente.", "success");
        router.refresh();
      } else {
        const errText = res.error || "Error al guardar enlace.";
        setLinkModalError(errText);
        showToast(errText, "error");
      }
    } catch (error) {
      const errText =
        error instanceof Error
          ? error.message
          : "Error inesperado al guardar enlace.";
      setLinkModalError(errText);
      showToast(errText, "error");
    } finally {
      setIsSavingLink(false);
    }
  };

  // Delete Link
  const handleDeleteLink = async (id: string, name: string) => {
    if (deletingLinkId) return;
    if (!confirm(`¿Eliminar enlace "${name}"?`)) return;

    setDeletingLinkId(id);
    try {
      const res = await adminDeleteLink(id);
      if (res.success) {
        setLinks((prev) => prev.filter((l) => l.id !== id));
        showToast("Enlace eliminado.", "success");
        router.refresh();
      } else {
        showToast(res.error || "Error al eliminar enlace.", "error");
      }
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Error inesperado al eliminar enlace.",
        "error"
      );
    } finally {
      setDeletingLinkId(null);
    }
  };

  // Open Create Experience
  const handleOpenCreateExperience = () => {
    setExperienceModalError(null);
    setEditingExperience({
      role: "",
      company: "",
      location: "Bahía Blanca, Buenos Aires",
      period: "",
      type: "Laboral",
      description: "",
      achievements: [],
      technologies: [],
      reference: "",
      order: 1,
    });
    setExpAchievementsInput("");
    setExpTechnologiesInput("");
    setIsExperienceModalOpen(true);
  };

  // Open Edit Experience
  const handleOpenEditExperience = (exp: ExperienceItem) => {
    setExperienceModalError(null);
    setEditingExperience({ ...exp });
    setExpAchievementsInput((exp.achievements ?? []).join("\n"));
    setExpTechnologiesInput((exp.technologies ?? []).join(", "));
    setIsExperienceModalOpen(true);
  };

  // Save Experience
  const handleSaveExperienceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !editingExperience ||
      !editingExperience.role?.trim() ||
      !editingExperience.company?.trim() ||
      isSavingExperience
    ) {
      return;
    }

    setIsSavingExperience(true);
    setExperienceModalError(null);

    try {
      const parsedAchievements = expAchievementsInput
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const parsedTechnologies = parseCommaList(expTechnologiesInput);

      const payload = {
        ...editingExperience,
        role: editingExperience.role.trim(),
        company: editingExperience.company.trim(),
        location: editingExperience.location?.trim() || "",
        period: editingExperience.period?.trim() || "",
        type: editingExperience.type?.trim() || "Laboral",
        description: editingExperience.description?.trim() || "",
        achievements: parsedAchievements,
        technologies:
          parsedTechnologies.length > 0 ? parsedTechnologies : undefined,
        reference: editingExperience.reference?.trim() || undefined,
        order: Math.max(
          1,
          Math.floor(Number(editingExperience.order) || experiences.length + 1)
        ),
      };

      const res = await adminSaveExperience(
        payload as Omit<ExperienceItem, "id"> & { id?: string }
      );
      if (res.success && res.experience) {
        setExperiences((prev) => {
          const idx = prev.findIndex((item) => item.id === res.experience!.id);
          const next =
            idx >= 0
              ? prev.map((item, i) => (i === idx ? res.experience! : item))
              : [...prev, res.experience!];
          return [...next].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        });
        setIsExperienceModalOpen(false);
        showToast("¡Experiencia guardada exitosamente!", "success");
        router.refresh();
      } else {
        const errText = res.error || "Error al guardar la experiencia.";
        setExperienceModalError(errText);
        showToast(errText, "error");
      }
    } catch (error) {
      const errText =
        error instanceof Error
          ? error.message
          : "Error inesperado al guardar la experiencia.";
      setExperienceModalError(errText);
      showToast(errText, "error");
    } finally {
      setIsSavingExperience(false);
    }
  };

  // Delete Experience
  const handleDeleteExperience = async (id: string, label: string) => {
    if (deletingExperienceId) return;
    if (!confirm(`¿Estás seguro de eliminar la experiencia "${label}"?`)) {
      return;
    }

    setDeletingExperienceId(id);
    try {
      const res = await adminDeleteExperience(id);
      if (res.success) {
        setExperiences((prev) => prev.filter((item) => item.id !== id));
        showToast("Experiencia eliminada correctamente.", "success");
        router.refresh();
      } else {
        showToast(res.error || "No se pudo eliminar la experiencia.", "error");
      }
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Error inesperado al eliminar la experiencia.",
        "error"
      );
    } finally {
      setDeletingExperienceId(null);
    }
  };

  const storageBadge =
    storageMode === "neon"
      ? {
          label: "Neon Postgres",
          className:
            "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
        }
      : storageMode === "local-json"
        ? {
            label: "JSON Local",
            className: "bg-sky-500/20 text-sky-300 border-sky-500/30",
          }
        : {
            label: "Sin DB conectada",
            className: "bg-amber-500/20 text-amber-300 border-amber-500/30",
          };

  return (
    <div className="min-h-screen pt-28 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Dashboard Top Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-2xl border border-zinc-800/80 bg-zinc-950/70 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <FolderKanban className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white flex flex-wrap items-center gap-2">
                <span>Admin Studio</span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded border ${storageBadge.className}`}
                >
                  {storageBadge.label}
                </span>
              </h1>
              <p className="text-xs text-zinc-400 font-mono">
                Agrega, edita o reorganiza proyectos, experiencia laboral y enlaces en tiempo real.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => signOut()}
              className="px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-400 hover:text-zinc-200 transition-colors flex items-center gap-1.5"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Cerrar Sesión</span>
            </button>
          </div>
        </div>

        {/* Warning banner when deployed on Vercel without DATABASE_URL */}
        {storageMode === "readonly-fallback" && (
          <div className="p-4 rounded-2xl border border-amber-500/40 bg-amber-950/30 text-amber-200 text-xs sm:text-sm flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-amber-100">
                Falta conectar Neon Postgres en Vercel
              </div>
              <p className="text-xs text-amber-200/80 leading-relaxed">
                El sistema de archivos en Vercel es de solo lectura, por lo que no se pueden guardar cambios sin una base de datos. Entrá a tu proyecto en Vercel →{" "}
                <strong>Storage → Marketplace → Neon</strong>, creá una base gratuita conectada a este proyecto y hacé un <strong>Redeploy</strong>. Las tablas y tus proyectos actuales se cargarán automáticamente.
              </p>
            </div>
          </div>
        )}

        {/* Fixed Global Toast (always visible over modals & scroll) */}
        {message && (
          <div
            role="status"
            className={`fixed bottom-6 right-6 z-[60] max-w-md p-4 rounded-xl border text-xs sm:text-sm flex items-center gap-2.5 shadow-2xl backdrop-blur-xl transition-all ${
              message.type === "success"
                ? "bg-emerald-950/90 border-emerald-500/60 text-emerald-200"
                : "bg-red-950/90 border-red-500/60 text-red-200"
            }`}
          >
            {message.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            )}
            <span className="flex-1">{message.text}</span>
            <button
              onClick={() => setMessage(null)}
              className="p-0.5 rounded hover:bg-white/10 text-current opacity-70 hover:opacity-100"
              aria-label="Cerrar notificación"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Tabs Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveTab("projects")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold font-mono transition-all ${
                activeTab === "projects"
                  ? "bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/20"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
              }`}
            >
              Proyectos ({projects.length})
            </button>
            <button
              onClick={() => setActiveTab("experience")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold font-mono transition-all ${
                activeTab === "experience"
                  ? "bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/20"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
              }`}
            >
              Experiencia ({experiences.length})
            </button>
            <button
              onClick={() => setActiveTab("links")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold font-mono transition-all ${
                activeTab === "links"
                  ? "bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/20"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
              }`}
            >
              Enlaces & Perfil ({links.length})
            </button>
            <button
              onClick={() => setActiveTab("docs")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold font-mono transition-all ${
                activeTab === "docs"
                  ? "bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/20"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
              }`}
            >
              Base de Datos
            </button>
          </div>

          {activeTab === "projects" && (
            <button
              onClick={handleOpenCreateProject}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold transition-all shadow-md shadow-emerald-500/20"
            >
              <Plus className="h-4 w-4" />
              <span>Nuevo Proyecto</span>
            </button>
          )}

          {activeTab === "experience" && (
            <button
              onClick={handleOpenCreateExperience}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold transition-all shadow-md shadow-emerald-500/20"
            >
              <Plus className="h-4 w-4" />
              <span>Nueva Experiencia</span>
            </button>
          )}

          {activeTab === "links" && (
            <button
              onClick={handleOpenCreateLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold transition-all shadow-md shadow-emerald-500/20"
            >
              <Plus className="h-4 w-4" />
              <span>Nuevo Enlace</span>
            </button>
          )}
        </div>

        {/* Tab Content: Projects */}
        {activeTab === "projects" && (
          <div className="space-y-4">
            {projects.length === 0 ? (
              <div className="p-10 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 text-center space-y-2">
                <p className="text-sm text-zinc-300 font-medium">
                  No hay proyectos cargados todavía.
                </p>
                <p className="text-xs text-zinc-500">
                  Hacé clic en &ldquo;Nuevo Proyecto&rdquo; para agregar el primero.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {projects.map((p) => {
                  const isDeleting = deletingProjectId === p.id;
                  return (
                    <div
                      key={p.id}
                      className="p-5 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 hover:border-zinc-700 transition-all"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                            {p.category}
                          </span>
                          <span className="text-xs font-mono text-zinc-500">
                            Orden: #{p.order}
                          </span>
                          <span className="text-xs font-mono text-zinc-500">
                            {p.timeline}
                          </span>
                          {p.featured && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-900 text-zinc-300 border border-zinc-800">
                              Destacado
                            </span>
                          )}
                        </div>

                        <h3 className="text-lg font-bold text-white flex flex-wrap items-center gap-2">
                          <span>{p.title}</span>
                          <span className="text-xs text-zinc-500 font-normal">
                            / {p.slug}
                          </span>
                        </h3>

                        <p className="text-xs text-zinc-400 line-clamp-2 max-w-3xl">
                          {p.description}
                        </p>

                        <div className="flex flex-wrap gap-1 pt-1">
                          {p.tags.map((t) => (
                            <span
                              key={t}
                              className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                        <button
                          onClick={() => handleOpenEditProject(p)}
                          disabled={isDeleting}
                          className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition-colors disabled:opacity-50"
                          title="Editar Proyecto"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <a
                          href={`/projects/${p.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-emerald-400 transition-colors"
                          title="Previsualizar Página"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                        <button
                          onClick={() => handleDeleteProject(p.id, p.title)}
                          disabled={isDeleting}
                          className="p-2 rounded-xl bg-zinc-900 hover:bg-red-950/60 border border-zinc-800 hover:border-red-500/40 text-zinc-400 hover:text-red-300 transition-colors disabled:opacity-50"
                          title="Eliminar Proyecto"
                        >
                          {isDeleting ? (
                            <Loader2 className="h-4 w-4 animate-spin text-red-400" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab Content: Experience */}
        {activeTab === "experience" && (
          <div className="space-y-4">
            {experiences.length === 0 ? (
              <div className="p-10 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 text-center space-y-2">
                <p className="text-sm text-zinc-300 font-medium">
                  No hay experiencias laborales cargadas todavía.
                </p>
                <p className="text-xs text-zinc-500">
                  Hacé clic en &ldquo;Nueva Experiencia&rdquo; para agregar la primera.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {experiences.map((exp) => {
                  const isDeleting = deletingExperienceId === exp.id;
                  return (
                    <div
                      key={exp.id}
                      className="p-5 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 hover:border-zinc-700 transition-all"
                    >
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                            {exp.type}
                          </span>
                          <span className="text-xs font-mono text-zinc-500">
                            Orden: #{exp.order}
                          </span>
                          {exp.period && (
                            <span className="text-xs font-mono text-zinc-400 inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-emerald-400" />
                              {exp.period}
                            </span>
                          )}
                          {exp.location && (
                            <span className="text-xs font-mono text-zinc-500 inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {exp.location}
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="text-lg font-bold text-white">
                            {exp.role}
                          </h3>
                          <div className="text-xs font-medium text-emerald-400 flex items-center gap-1.5 mt-0.5">
                            <Building2 className="h-3.5 w-3.5" />
                            <span>{exp.company}</span>
                          </div>
                        </div>

                        {exp.description && (
                          <p className="text-xs text-zinc-400 line-clamp-2 max-w-3xl">
                            {exp.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {exp.achievements?.length > 0 && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-900 text-zinc-300 border border-zinc-800">
                              {exp.achievements.length} aportes
                            </span>
                          )}
                          {(exp.technologies ?? []).map((tech) => (
                            <span
                              key={tech}
                              className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800"
                            >
                              {tech}
                            </span>
                          ))}
                          {exp.reference && (
                            <span className="text-[10px] font-mono text-zinc-500 ml-1">
                              Ref: {exp.reference}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                        <button
                          onClick={() => handleOpenEditExperience(exp)}
                          disabled={isDeleting}
                          className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition-colors disabled:opacity-50"
                          title="Editar Experiencia"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() =>
                            handleDeleteExperience(
                              exp.id,
                              `${exp.role} — ${exp.company}`
                            )
                          }
                          disabled={isDeleting}
                          className="p-2 rounded-xl bg-zinc-900 hover:bg-red-950/60 border border-zinc-800 hover:border-red-500/40 text-zinc-400 hover:text-red-300 transition-colors disabled:opacity-50"
                          title="Eliminar Experiencia"
                        >
                          {isDeleting ? (
                            <Loader2 className="h-4 w-4 animate-spin text-red-400" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab Content: Links */}
        {activeTab === "links" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {links.map((link) => {
                const isDeleting = deletingLinkId === link.id;
                return (
                  <div
                    key={link.id}
                    className="p-5 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm">
                          {link.name}
                        </span>
                        {link.highlight && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                            Destacado
                          </span>
                        )}
                      </div>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-zinc-400 hover:text-emerald-400 truncate block mt-0.5"
                      >
                        {link.url}
                      </a>
                      <div className="text-[10px] font-mono text-zinc-500 mt-1 uppercase">
                        Icono: {link.icon}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          setLinkModalError(null);
                          setEditingLink({ ...link });
                          setIsLinkModalOpen(true);
                        }}
                        disabled={isDeleting}
                        className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-50"
                        title="Editar"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteLink(link.id, link.name)}
                        disabled={isDeleting}
                        className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-400 disabled:opacity-50"
                        title="Eliminar"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-red-400" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab Content: Database & Neon Status */}
        {activeTab === "docs" && (
          <div className="p-6 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <Database className="h-5 w-5 text-emerald-400" />
                <h2 className="text-lg font-bold text-white">
                  Persistencia con Neon Postgres
                </h2>
              </div>
              <span
                className={`text-xs font-mono px-3 py-1 rounded-full border ${storageBadge.className}`}
              >
                Estado actual: {storageBadge.label}
              </span>
            </div>

            <div className="space-y-4 text-xs sm:text-sm text-zinc-300 leading-relaxed">
              <p>
                El portafolio usa <strong>Neon Serverless Postgres</strong> en producción (Vercel) y crea/carga automáticamente las tablas <code className="text-emerald-400">portfolio_projects</code>, <code className="text-emerald-400">portfolio_experiences</code>, <code className="text-emerald-400">portfolio_links</code> y <code className="text-emerald-400">portfolio_images</code> (para las capturas subidas).
              </p>
              <ul className="list-disc pl-5 space-y-2 text-zinc-400">
                <li>
                  <strong>Producción (Vercel + Neon):</strong> Al detectar <code className="text-emerald-400">PORTAFOLIO_DATABASE_URL</code> o <code className="text-emerald-400">DATABASE_URL</code>, todas las lecturas y escrituras del admin persisten en Neon Postgres e invalidan el caché de Next.js al instante.
                </li>
                <li>
                  <strong>Desarrollo Local:</strong> Si no definís un <code className="text-emerald-400">DATABASE_URL</code> de Neon en <code className="text-zinc-200">.env.local</code>, utiliza automáticamente el archivo local <code className="text-zinc-200">src/data/projects-data.json</code>.
                </li>
              </ul>

              <div className="p-4 rounded-xl bg-zinc-900/90 border border-zinc-800 font-mono text-xs text-emerald-300 space-y-1.5">
                <div className="text-zinc-500">
                  // Cómo activar Neon Postgres en Vercel (gratis, 1 minuto):
                </div>
                <div>1. En Vercel Dashboard → tu proyecto → pestaña Storage</div>
                <div>2. Create Database → Marketplace → Neon (Serverless Postgres)</div>
                <div>3. Conectarlo a Production (inyecta DATABASE_URL automáticamente)</div>
                <div>4. Hacer Redeploy del último deployment</div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Project Form */}
        {isProjectModalOpen && editingProject && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
            <div className="relative w-full max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6 sm:p-8 shadow-2xl space-y-6 my-8 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-emerald-400" />
                  <span>
                    {editingProject.id ? "Editar Proyecto" : "Nuevo Proyecto"}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={handleCloseProjectModal}
                  disabled={isSavingProject}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 disabled:opacity-50"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {projectModalError && (
                <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-500/50 text-red-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{projectModalError}</span>
                </div>
              )}

              <form
                onSubmit={handleSaveProjectSubmit}
                className="space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">
                      Título del Proyecto *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingProject.title || ""}
                      onChange={(e) =>
                        setEditingProject({
                          ...editingProject,
                          title: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">
                      Subtítulo / Rol breve
                    </label>
                    <input
                      type="text"
                      value={editingProject.subtitle || ""}
                      onChange={(e) =>
                        setEditingProject({
                          ...editingProject,
                          subtitle: e.target.value,
                        })
                      }
                      placeholder="Ej: Juego de Mesa Digital Multijugador"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">Categoría</label>
                    <select
                      value={editingProject.category || "Full Stack"}
                      onChange={(e) =>
                        setEditingProject({
                          ...editingProject,
                          category: e.target.value as Project["category"],
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="Full Stack">Full Stack</option>
                      <option value="Frontend">Frontend</option>
                      <option value="Backend">Backend</option>
                      <option value="Real-time">Real-time</option>
                      <option value="Data & Tools">Data & Tools</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">
                      Timeline / Año
                    </label>
                    <input
                      type="text"
                      value={editingProject.timeline || "2026"}
                      onChange={(e) =>
                        setEditingProject({
                          ...editingProject,
                          timeline: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">
                      Orden en grilla
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={editingProject.order ?? ""}
                      onKeyDown={(e) => {
                        if (["-", "+", "e", "E", ".", ","].includes(e.key)) {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setEditingProject({
                          ...editingProject,
                          order:
                            raw === ""
                              ? undefined
                              : Math.max(1, Math.floor(Number(raw)) || 1),
                        });
                      }}
                      onBlur={() => {
                        if (!editingProject.order || editingProject.order < 1) {
                          setEditingProject({ ...editingProject, order: 1 });
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-zinc-300">
                    Descripción Corta (Tarjeta)
                  </label>
                  <textarea
                    rows={2}
                    value={editingProject.description || ""}
                    onChange={(e) =>
                      setEditingProject({
                        ...editingProject,
                        description: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-zinc-300">
                    Descripción Detallada (Página de Detalle)
                  </label>
                  <textarea
                    rows={4}
                    value={editingProject.longDescription || ""}
                    onChange={(e) =>
                      setEditingProject({
                        ...editingProject,
                        longDescription: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">
                      URL del Repositorio de GitHub *
                    </label>
                    <input
                      type="url"
                      required
                      value={editingProject.githubUrl || ""}
                      onChange={(e) =>
                        setEditingProject({
                          ...editingProject,
                          githubUrl: e.target.value,
                        })
                      }
                      placeholder="https://github.com/jereet/..."
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">
                      URL de Demo en Vivo (Opcional)
                    </label>
                    <input
                      type="text"
                      value={editingProject.liveUrl || ""}
                      onChange={(e) =>
                        setEditingProject({
                          ...editingProject,
                          liveUrl: e.target.value,
                        })
                      }
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-zinc-300">
                    Tags (Separados por coma)
                  </label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="React, TypeScript, Tailwind, WebSockets"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-zinc-300">
                    Tecnologías Detalladas (Separadas por coma)
                  </label>
                  <input
                    type="text"
                    value={technologiesInput}
                    onChange={(e) => setTechnologiesInput(e.target.value)}
                    placeholder="React 19, TypeScript, Next.js, Framer Motion"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <ProjectImagesUploader
                  images={editingImages}
                  onChange={setEditingImages}
                  onUploadedNewImage={(url) =>
                    setSessionUploadedUrls((prev) => [...prev, url])
                  }
                  disabled={isSavingProject}
                />

                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="checkbox"
                    id="featured"
                    checked={editingProject.featured || false}
                    onChange={(e) =>
                      setEditingProject({
                        ...editingProject,
                        featured: e.target.checked,
                      })
                    }
                    className="rounded bg-zinc-900 border-zinc-800 text-emerald-500 focus:ring-emerald-500"
                  />
                  <label
                    htmlFor="featured"
                    className="font-mono text-zinc-300 cursor-pointer"
                  >
                    Destacar en la página de inicio
                  </label>
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={handleCloseProjectModal}
                    disabled={isSavingProject}
                    className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 font-medium disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingProject}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold shadow-md shadow-emerald-500/20 disabled:opacity-60"
                  >
                    {isSavingProject ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Guardando...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        <span>Guardar Proyecto</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Link Form */}
        {isLinkModalOpen && editingLink && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="relative w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <h3 className="font-bold text-white text-base">
                  {editingLink.id ? "Editar Enlace" : "Nuevo Enlace"}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsLinkModalOpen(false)}
                  disabled={isSavingLink}
                  className="p-1 rounded-lg text-zinc-400 hover:text-white disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {linkModalError && (
                <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/50 text-red-200 text-xs flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{linkModalError}</span>
                </div>
              )}

              <form onSubmit={handleSaveLinkSubmit} className="space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="font-mono text-zinc-300">
                    Nombre del Enlace *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingLink.name || ""}
                    onChange={(e) =>
                      setEditingLink({ ...editingLink, name: e.target.value })
                    }
                    placeholder="Ej: Twitter / X, Artículos, Kaggle"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-zinc-300">
                    URL de Destino *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingLink.url || ""}
                    onChange={(e) =>
                      setEditingLink({ ...editingLink, url: e.target.value })
                    }
                    placeholder="https://... o mailto:... o /cv/..."
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-zinc-300">
                    Tipo de Icono
                  </label>
                  <select
                    value={editingLink.icon || "globe"}
                    onChange={(e) =>
                      setEditingLink({
                        ...editingLink,
                        icon: e.target.value as SocialLink["icon"],
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="globe">Globe (Web general)</option>
                    <option value="github">GitHub</option>
                    <option value="linkedin">LinkedIn</option>
                    <option value="mail">Mail / Correo</option>
                    <option value="file-text">Documento / PDF</option>
                    <option value="twitter">Twitter / X</option>
                  </select>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="highlightLink"
                    checked={editingLink.highlight || false}
                    onChange={(e) =>
                      setEditingLink({
                        ...editingLink,
                        highlight: e.target.checked,
                      })
                    }
                    className="rounded bg-zinc-900 border-zinc-800 text-emerald-500 focus:ring-emerald-500"
                  />
                  <label
                    htmlFor="highlightLink"
                    className="font-mono text-zinc-300 cursor-pointer"
                  >
                    Destacar en la barra social
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setIsLinkModalOpen(false)}
                    disabled={isSavingLink}
                    className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingLink}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold disabled:opacity-60"
                  >
                    {isSavingLink ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Guardando...</span>
                      </>
                    ) : (
                      <span>Guardar</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Experience Form */}
        {isExperienceModalOpen && editingExperience && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
            <div className="relative w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6 sm:p-8 shadow-2xl space-y-6 my-8 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Briefcase className="h-5 w-5 text-emerald-400" />
                  <span>
                    {editingExperience.id
                      ? "Editar Experiencia Laboral"
                      : "Nueva Experiencia Laboral"}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => setIsExperienceModalOpen(false)}
                  disabled={isSavingExperience}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 disabled:opacity-50"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {experienceModalError && (
                <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-500/50 text-red-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{experienceModalError}</span>
                </div>
              )}

              <form
                onSubmit={handleSaveExperienceSubmit}
                className="space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">
                      Puesto / Rol *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingExperience.role || ""}
                      onChange={(e) =>
                        setEditingExperience({
                          ...editingExperience,
                          role: e.target.value,
                        })
                      }
                      placeholder="Ej: Desarrollador Fullstack"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">
                      Empresa / Organización *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingExperience.company || ""}
                      onChange={(e) =>
                        setEditingExperience({
                          ...editingExperience,
                          company: e.target.value,
                        })
                      }
                      placeholder="Ej: Bahía Blanca Plaza Shopping"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">Tipo</label>
                    <select
                      value={editingExperience.type || "Laboral"}
                      onChange={(e) =>
                        setEditingExperience({
                          ...editingExperience,
                          type: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="Laboral">Laboral</option>
                      <option value="Pasantía Profesionalizante">
                        Pasantía Profesionalizante
                      </option>
                      <option value="Freelance">Freelance</option>
                      <option value="Proyecto Independiente">
                        Proyecto Independiente
                      </option>
                      <option value="Docencia / Tutoría">
                        Docencia / Tutoría
                      </option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">Período *</label>
                    <input
                      type="text"
                      required
                      value={editingExperience.period || ""}
                      onChange={(e) =>
                        setEditingExperience({
                          ...editingExperience,
                          period: e.target.value,
                        })
                      }
                      placeholder="Ej: Marzo 2026 - Presente"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">
                      Orden (1 = arriba)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={editingExperience.order ?? ""}
                      onKeyDown={(e) => {
                        if (["-", "+", "e", "E", ".", ","].includes(e.key)) {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setEditingExperience({
                          ...editingExperience,
                          order:
                            raw === ""
                              ? undefined
                              : Math.max(1, Math.floor(Number(raw)) || 1),
                        });
                      }}
                      onBlur={() => {
                        if (
                          !editingExperience.order ||
                          editingExperience.order < 1
                        ) {
                          setEditingExperience({
                            ...editingExperience,
                            order: 1,
                          });
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">Ubicación</label>
                    <input
                      type="text"
                      value={editingExperience.location || ""}
                      onChange={(e) =>
                        setEditingExperience({
                          ...editingExperience,
                          location: e.target.value,
                        })
                      }
                      placeholder="Ej: Bahía Blanca, Buenos Aires"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-zinc-300">
                      Referencia (Opcional)
                    </label>
                    <input
                      type="text"
                      value={editingExperience.reference || ""}
                      onChange={(e) =>
                        setEditingExperience({
                          ...editingExperience,
                          reference: e.target.value,
                        })
                      }
                      placeholder="Ej: Nombre Apellido — Teléfono"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-zinc-300">
                    Descripción general
                  </label>
                  <textarea
                    rows={3}
                    value={editingExperience.description || ""}
                    onChange={(e) =>
                      setEditingExperience({
                        ...editingExperience,
                        description: e.target.value,
                      })
                    }
                    placeholder="Resumen breve del puesto y el contexto de trabajo..."
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-zinc-300">
                    Responsabilidades y Aportes (uno por línea)
                  </label>
                  <textarea
                    rows={4}
                    value={expAchievementsInput}
                    onChange={(e) => setExpAchievementsInput(e.target.value)}
                    placeholder={"Desarrollo de interfaces responsive.\nIntegración con APIs REST y PostgreSQL."}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-zinc-300">
                    Tecnologías (Opcional, separadas por coma)
                  </label>
                  <input
                    type="text"
                    value={expTechnologiesInput}
                    onChange={(e) => setExpTechnologiesInput(e.target.value)}
                    placeholder="TypeScript, Next.js, PostgreSQL, Tailwind CSS"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setIsExperienceModalOpen(false)}
                    disabled={isSavingExperience}
                    className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 font-medium disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingExperience}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold shadow-md shadow-emerald-500/20 disabled:opacity-60"
                  >
                    {isSavingExperience ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Guardando...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        <span>Guardar Experiencia</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
