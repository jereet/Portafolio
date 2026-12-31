"use server";

import { revalidatePath, updateTag } from "next/cache";
import {
  saveProject,
  deleteProject,
  saveLink,
  deleteLink,
  saveExperience,
  deleteExperience,
} from "@/lib/projects-service";
import { ExperienceItem, Project, SocialLink } from "@/types";
import { isAdmin } from "@/lib/admin-auth";

export async function adminSaveProject(
  projectData: Omit<Project, "id"> & { id?: string }
) {
  if (!(await isAdmin())) {
    return {
      success: false,
      error: "No autorizado. Iniciá sesión con tu cuenta de administrador.",
    };
  }

  try {
    const saved = await saveProject(projectData);
    updateTag("projects");
    updateTag(`project-${saved.slug}`);
    revalidatePath("/");
    revalidatePath("/projects");
    revalidatePath(`/projects/${saved.slug}`);
    revalidatePath("/admin");
    return { success: true, project: saved };
  } catch (error) {
    console.error("[adminSaveProject] Error:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "No se pudo guardar el proyecto.",
    };
  }
}

export async function adminDeleteProject(id: string) {
  if (!(await isAdmin())) {
    return {
      success: false,
      error: "No autorizado. Iniciá sesión con tu cuenta de administrador.",
    };
  }

  try {
    const result = await deleteProject(id);
    if (!result.deleted) {
      return {
        success: false,
        error: "No se encontró el proyecto para eliminar.",
      };
    }

    updateTag("projects");
    if (result.slug) {
      updateTag(`project-${result.slug}`);
      revalidatePath(`/projects/${result.slug}`);
    }
    revalidatePath("/");
    revalidatePath("/projects");
    revalidatePath("/admin");
    return { success: true };
  } catch (error) {
    console.error("[adminDeleteProject] Error:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "No se pudo eliminar el proyecto.",
    };
  }
}

export async function adminSaveLink(
  linkData: Omit<SocialLink, "id"> & { id?: string }
) {
  if (!(await isAdmin())) {
    return {
      success: false,
      error: "No autorizado. Iniciá sesión con tu cuenta de administrador.",
    };
  }

  try {
    const saved = await saveLink(linkData);
    updateTag("links");
    revalidatePath("/");
    revalidatePath("/about");
    revalidatePath("/contact");
    revalidatePath("/admin");
    return { success: true, link: saved };
  } catch (error) {
    console.error("[adminSaveLink] Error:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "No se pudo guardar el enlace.",
    };
  }
}

export async function adminDeleteLink(id: string) {
  if (!(await isAdmin())) {
    return {
      success: false,
      error: "No autorizado. Iniciá sesión con tu cuenta de administrador.",
    };
  }

  try {
    const ok = await deleteLink(id);
    if (!ok) {
      return {
        success: false,
        error: "No se encontró el enlace para eliminar.",
      };
    }

    updateTag("links");
    revalidatePath("/");
    revalidatePath("/contact");
    revalidatePath("/admin");
    return { success: true };
  } catch (error) {
    console.error("[adminDeleteLink] Error:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "No se pudo eliminar el enlace.",
    };
  }
}

export async function adminSaveExperience(
  experienceData: Omit<ExperienceItem, "id"> & { id?: string }
) {
  if (!(await isAdmin())) {
    return {
      success: false,
      error: "No autorizado. Iniciá sesión con tu cuenta de administrador.",
    };
  }

  try {
    const saved = await saveExperience(experienceData);
    updateTag("experiences");
    revalidatePath("/");
    revalidatePath("/about");
    revalidatePath("/admin");
    return { success: true, experience: saved };
  } catch (error) {
    console.error("[adminSaveExperience] Error:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "No se pudo guardar la experiencia.",
    };
  }
}

export async function adminDeleteExperience(id: string) {
  if (!(await isAdmin())) {
    return {
      success: false,
      error: "No autorizado. Iniciá sesión con tu cuenta de administrador.",
    };
  }

  try {
    const ok = await deleteExperience(id);
    if (!ok) {
      return {
        success: false,
        error: "No se encontró la experiencia para eliminar.",
      };
    }

    updateTag("experiences");
    revalidatePath("/");
    revalidatePath("/about");
    revalidatePath("/admin");
    return { success: true };
  } catch (error) {
    console.error("[adminDeleteExperience] Error:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "No se pudo eliminar la experiencia.",
    };
  }
}
