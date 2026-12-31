import "server-only";
import fs from "fs";
import path from "path";
import { cacheLife, cacheTag } from "next/cache";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import bundledSeedData from "@/data/projects-data.json";
import { experiences as defaultExperiences } from "@/data/experience";
import { getDatabaseUrl, getSql, getStorageMode } from "@/lib/db";
import { cleanupOrphanedImages } from "@/lib/images-service";
import { DEFAULT_CV_URL, LEGACY_LOCAL_CV_PATH } from "@/lib/cv";
import {
  ExperienceItem,
  Project,
  ProjectChallenge,
  ProjectStat,
  SocialLink,
} from "@/types";

export { getStorageMode, type StorageMode } from "@/lib/db";

const DATA_PATH = path.join(process.cwd(), "src", "data", "projects-data.json");

interface DataStore {
  projects: Project[];
  links: SocialLink[];
  experiences?: ExperienceItem[];
}

function getBundledSeedData(): DataStore {
  const raw = bundledSeedData as unknown as DataStore;
  return {
    projects: Array.isArray(raw.projects) ? raw.projects : [],
    links: Array.isArray(raw.links) ? raw.links : [],
    experiences: Array.isArray(raw.experiences)
      ? raw.experiences
      : defaultExperiences,
  };
}

function readLocalJson(): DataStore {
  try {
    if (!fs.existsSync(DATA_PATH)) {
      return getBundledSeedData();
    }
    const content = fs.readFileSync(DATA_PATH, "utf-8");
    return JSON.parse(content) as DataStore;
  } catch (error) {
    console.error("Error reading projects-data.json:", error);
    return getBundledSeedData();
  }
}

function writeLocalJson(data: DataStore): void {
  if (process.env.VERCEL === "1") {
    throw new Error(
      "No se puede escribir en disco en Vercel. Conectá Neon Postgres desde Vercel Marketplace (DATABASE_URL) y redesplegá."
    );
  }

  try {
    const dir = path.dirname(DATA_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (error) {
    console.error("Error writing projects-data.json:", error);
    throw new Error(
      "No se pudo guardar la información en el archivo local. Para producción en Vercel, configurá Neon Postgres (DATABASE_URL)."
    );
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

function normalizeOrder(order: unknown, fallback: number): number {
  if (order === undefined || order === null || order === "") {
    return Math.max(1, Math.floor(fallback));
  }
  const num = Number(order);
  if (!Number.isFinite(num)) {
    return Math.max(1, Math.floor(fallback));
  }
  return Math.max(1, Math.floor(num));
}

function parseArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapRowToProject(row: Record<string, unknown>): Project {
  const images = parseArray<string>(row.images);
  const stats = parseArray<ProjectStat>(row.stats);

  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    subtitle: String(row.subtitle ?? ""),
    description: String(row.description ?? ""),
    longDescription: String(row.long_description ?? ""),
    category: (String(row.category ?? "Full Stack") as Project["category"]),
    tags: parseArray<string>(row.tags),
    technologies: parseArray<string>(row.technologies),
    featured: Boolean(row.featured),
    githubUrl: String(row.github_url ?? ""),
    liveUrl: row.live_url ? String(row.live_url) : undefined,
    role: String(row.role ?? ""),
    timeline: String(row.timeline ?? "2026"),
    architecture: parseArray<string>(row.architecture),
    challenges: parseArray<ProjectChallenge>(row.challenges),
    features: parseArray<string>(row.features),
    image: String(row.image ?? "/projects/default.webp"),
    images: images.length > 0 ? images : undefined,
    stats: stats.length > 0 ? stats : undefined,
    order: Number(row.sort_order ?? 0),
  };
}

function mapRowToLink(row: Record<string, unknown>): SocialLink {
  return {
    id: String(row.id),
    name: String(row.name),
    url: String(row.url),
    icon: (String(row.icon ?? "globe") as SocialLink["icon"]),
    highlight: Boolean(row.highlight),
  };
}

function mapRowToExperience(row: Record<string, unknown>): ExperienceItem {
  const technologies = parseArray<string>(row.technologies);
  return {
    id: String(row.id),
    role: String(row.role),
    company: String(row.company),
    location: String(row.location ?? ""),
    period: String(row.period ?? ""),
    type: String(row.type ?? "Laboral"),
    description: String(row.description ?? ""),
    achievements: parseArray<string>(row.achievements),
    technologies: technologies.length > 0 ? technologies : undefined,
    reference: row.reference ? String(row.reference) : undefined,
    order: Number(row.sort_order ?? 0),
  };
}

async function upsertExperienceRow(
  sql: NeonQueryFunction<false, false>,
  exp: ExperienceItem
): Promise<void> {
  await sql`
    INSERT INTO portfolio_experiences (
      id, role, company, location, period, type,
      description, achievements, technologies, reference, sort_order, updated_at
    ) VALUES (
      ${exp.id},
      ${exp.role},
      ${exp.company},
      ${exp.location ?? ""},
      ${exp.period ?? ""},
      ${exp.type ?? "Laboral"},
      ${exp.description ?? ""},
      ${JSON.stringify(exp.achievements ?? [])}::jsonb,
      ${JSON.stringify(exp.technologies ?? [])}::jsonb,
      ${exp.reference ?? null},
      ${Number(exp.order ?? 0)},
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      role = EXCLUDED.role,
      company = EXCLUDED.company,
      location = EXCLUDED.location,
      period = EXCLUDED.period,
      type = EXCLUDED.type,
      description = EXCLUDED.description,
      achievements = EXCLUDED.achievements,
      technologies = EXCLUDED.technologies,
      reference = EXCLUDED.reference,
      sort_order = EXCLUDED.sort_order,
      updated_at = NOW()
  `;
}

async function upsertProjectRow(
  sql: NeonQueryFunction<false, false>,
  project: Project
): Promise<void> {
  await sql`
    INSERT INTO portfolio_projects (
      id, slug, title, subtitle, description, long_description,
      category, tags, technologies, featured, github_url, live_url,
      role, timeline, architecture, challenges, features,
      image, images, stats, sort_order, updated_at
    ) VALUES (
      ${project.id},
      ${project.slug},
      ${project.title},
      ${project.subtitle ?? ""},
      ${project.description ?? ""},
      ${project.longDescription ?? ""},
      ${project.category ?? "Full Stack"},
      ${JSON.stringify(project.tags ?? [])}::jsonb,
      ${JSON.stringify(project.technologies ?? [])}::jsonb,
      ${Boolean(project.featured)},
      ${project.githubUrl ?? ""},
      ${project.liveUrl ?? null},
      ${project.role ?? ""},
      ${project.timeline ?? "2026"},
      ${JSON.stringify(project.architecture ?? [])}::jsonb,
      ${JSON.stringify(project.challenges ?? [])}::jsonb,
      ${JSON.stringify(project.features ?? [])}::jsonb,
      ${project.image ?? "/projects/default.webp"},
      ${JSON.stringify(project.images ?? [])}::jsonb,
      ${JSON.stringify(project.stats ?? [])}::jsonb,
      ${Number(project.order ?? 0)},
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      slug = EXCLUDED.slug,
      title = EXCLUDED.title,
      subtitle = EXCLUDED.subtitle,
      description = EXCLUDED.description,
      long_description = EXCLUDED.long_description,
      category = EXCLUDED.category,
      tags = EXCLUDED.tags,
      technologies = EXCLUDED.technologies,
      featured = EXCLUDED.featured,
      github_url = EXCLUDED.github_url,
      live_url = EXCLUDED.live_url,
      role = EXCLUDED.role,
      timeline = EXCLUDED.timeline,
      architecture = EXCLUDED.architecture,
      challenges = EXCLUDED.challenges,
      features = EXCLUDED.features,
      image = EXCLUDED.image,
      images = EXCLUDED.images,
      stats = EXCLUDED.stats,
      sort_order = EXCLUDED.sort_order,
      updated_at = NOW()
  `;
}

async function upsertLinkRow(
  sql: NeonQueryFunction<false, false>,
  link: SocialLink,
  sortOrder: number
): Promise<void> {
  await sql`
    INSERT INTO portfolio_links (
      id, name, url, icon, highlight, sort_order, updated_at
    ) VALUES (
      ${link.id},
      ${link.name},
      ${link.url},
      ${link.icon ?? "globe"},
      ${Boolean(link.highlight)},
      ${sortOrder},
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      url = EXCLUDED.url,
      icon = EXCLUDED.icon,
      highlight = EXCLUDED.highlight,
      updated_at = NOW()
  `;
}

let initPromise: Promise<void> | null = null;

async function ensureDatabaseReady(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const sql = getSql();

      await sql`
        CREATE TABLE IF NOT EXISTS portfolio_meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS portfolio_projects (
          id TEXT PRIMARY KEY,
          slug TEXT UNIQUE NOT NULL,
          title TEXT NOT NULL,
          subtitle TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          long_description TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'Full Stack',
          tags JSONB NOT NULL DEFAULT '[]'::jsonb,
          technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
          featured BOOLEAN NOT NULL DEFAULT false,
          github_url TEXT NOT NULL DEFAULT '',
          live_url TEXT,
          role TEXT NOT NULL DEFAULT '',
          timeline TEXT NOT NULL DEFAULT '2026',
          architecture JSONB NOT NULL DEFAULT '[]'::jsonb,
          challenges JSONB NOT NULL DEFAULT '[]'::jsonb,
          features JSONB NOT NULL DEFAULT '[]'::jsonb,
          image TEXT NOT NULL DEFAULT '/projects/default.webp',
          images JSONB NOT NULL DEFAULT '[]'::jsonb,
          stats JSONB NOT NULL DEFAULT '[]'::jsonb,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS portfolio_links (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          url TEXT NOT NULL,
          icon TEXT NOT NULL DEFAULT 'globe',
          highlight BOOLEAN NOT NULL DEFAULT false,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS portfolio_experiences (
          id TEXT PRIMARY KEY,
          role TEXT NOT NULL,
          company TEXT NOT NULL,
          location TEXT NOT NULL DEFAULT '',
          period TEXT NOT NULL DEFAULT '',
          type TEXT NOT NULL DEFAULT 'Laboral',
          description TEXT NOT NULL DEFAULT '',
          achievements JSONB NOT NULL DEFAULT '[]'::jsonb,
          technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
          reference TEXT,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      const metaRows = await sql`
        SELECT value FROM portfolio_meta WHERE key = 'seeded_v1' LIMIT 1
      `;

      if (metaRows.length === 0) {
        const seedData = getBundledSeedData();
        const projectCountRows = await sql`
          SELECT COUNT(*)::int AS count FROM portfolio_projects
        `;
        const linkCountRows = await sql`
          SELECT COUNT(*)::int AS count FROM portfolio_links
        `;

        if (Number(projectCountRows[0]?.count ?? 0) === 0) {
          for (const project of seedData.projects) {
            await upsertProjectRow(sql, project);
          }
        }

        if (Number(linkCountRows[0]?.count ?? 0) === 0) {
          for (let index = 0; index < seedData.links.length; index++) {
            await upsertLinkRow(sql, seedData.links[index], index + 1);
          }
        }

        await sql`
          INSERT INTO portfolio_meta (key, value)
          VALUES ('seeded_v1', 'true')
          ON CONFLICT (key) DO NOTHING
        `;
      }

      const expMetaRows = await sql`
        SELECT value FROM portfolio_meta WHERE key = 'seeded_experiences_v1' LIMIT 1
      `;

      if (expMetaRows.length === 0) {
        const expCountRows = await sql`
          SELECT COUNT(*)::int AS count FROM portfolio_experiences
        `;

        if (Number(expCountRows[0]?.count ?? 0) === 0) {
          for (let index = 0; index < defaultExperiences.length; index++) {
            await upsertExperienceRow(sql, {
              ...defaultExperiences[index],
              order: defaultExperiences[index].order ?? index + 1,
            });
          }
        }

        await sql`
          INSERT INTO portfolio_meta (key, value)
          VALUES ('seeded_experiences_v1', 'true')
          ON CONFLICT (key) DO NOTHING
        `;
      }

      // Migrate legacy local CV path to the Google Drive link (never overwrites custom URLs)
      await sql`
        UPDATE portfolio_links
        SET url = ${DEFAULT_CV_URL}, updated_at = NOW()
        WHERE id = 'link-cv' AND url = ${LEGACY_LOCAL_CV_PATH}
      `;
    })().catch((error) => {
      initPromise = null;
      throw error;
    });
  }

  return initPromise;
}

export async function getAllProjectsFresh(): Promise<Project[]> {
  if (getDatabaseUrl()) {
    await ensureDatabaseReady();
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM portfolio_projects
      ORDER BY sort_order ASC, created_at ASC
    `;
    return rows.map((row) => mapRowToProject(row as Record<string, unknown>));
  }

  const data = readLocalJson();
  return [...data.projects].sort((a, b) => a.order - b.order);
}

export async function getAllLinksFresh(): Promise<SocialLink[]> {
  if (getDatabaseUrl()) {
    await ensureDatabaseReady();
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM portfolio_links
      ORDER BY sort_order ASC, created_at ASC
    `;
    return rows.map((row) => mapRowToLink(row as Record<string, unknown>));
  }

  const data = readLocalJson();
  return data.links || [];
}

export async function getAllExperiencesFresh(): Promise<ExperienceItem[]> {
  if (getDatabaseUrl()) {
    await ensureDatabaseReady();
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM portfolio_experiences
      ORDER BY sort_order ASC, created_at ASC
    `;
    return rows.map((row) => mapRowToExperience(row as Record<string, unknown>));
  }

  const data = readLocalJson();
  const list = Array.isArray(data.experiences)
    ? data.experiences
    : defaultExperiences;
  return [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export async function getAllExperiences(): Promise<ExperienceItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("experiences");
  return getAllExperiencesFresh();
}

export async function getAllProjects(): Promise<Project[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("projects");
  return getAllProjectsFresh();
}

export async function getFeaturedProjects(): Promise<Project[]> {
  const projects = await getAllProjects();
  return projects.filter((p) => p.featured);
}

export async function getProjectBySlug(slug: string): Promise<Project | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("projects");
  cacheTag(`project-${slug}`);

  if (getDatabaseUrl()) {
    await ensureDatabaseReady();
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM portfolio_projects
      WHERE slug = ${slug}
      LIMIT 1
    `;
    if (rows.length === 0) return null;
    return mapRowToProject(rows[0] as Record<string, unknown>);
  }

  const data = readLocalJson();
  return data.projects.find((p) => p.slug === slug) || null;
}

export async function getAllLinks(): Promise<SocialLink[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("links");
  return getAllLinksFresh();
}

export async function saveProject(
  project: Omit<Project, "id"> & { id?: string }
): Promise<Project> {
  const mode = getStorageMode();
  if (mode === "readonly-fallback") {
    throw new Error(
      "No hay base de datos configurada en Vercel. Agregá Neon Postgres desde Vercel Marketplace (variable DATABASE_URL) y redesplegá para guardar cambios."
    );
  }

  const id = project.id?.trim() || `proj-${Date.now()}`;
  const baseSlug =
    slugify(project.slug?.trim() || project.title) || `proyecto-${Date.now()}`;

  const normalizedLiveUrl = project.liveUrl?.trim() || undefined;
  const normalizedImages =
    Array.isArray(project.images) && project.images.length > 0
      ? project.images.filter(Boolean)
      : undefined;

  if (mode === "neon") {
    await ensureDatabaseReady();
    const sql = getSql();

    const previousRows = await sql`
      SELECT image, images FROM portfolio_projects
      WHERE id = ${id}
      LIMIT 1
    `;
    const previousUrls: string[] = [];
    if (previousRows.length > 0) {
      const prevRow = previousRows[0] as Record<string, unknown>;
      if (prevRow.image) previousUrls.push(String(prevRow.image));
      previousUrls.push(...parseArray<string>(prevRow.images));
    }

    const conflictingRows = await sql`
      SELECT id FROM portfolio_projects
      WHERE slug = ${baseSlug} AND id <> ${id}
      LIMIT 1
    `;

    const finalSlug =
      conflictingRows.length > 0
        ? `${baseSlug}-${Date.now().toString(36).slice(-4)}`
        : baseSlug;

    let fallbackOrder = 1;
    if (project.order === undefined || project.order === null || Number.isNaN(project.order)) {
      const countRows = await sql`
        SELECT COALESCE(MAX(sort_order), 0)::int AS max_order FROM portfolio_projects
      `;
      fallbackOrder = Number(countRows[0]?.max_order ?? 0) + 1;
    }
    const order = normalizeOrder(project.order, fallbackOrder);

    const fullProject: Project = {
      ...project,
      id,
      slug: finalSlug,
      subtitle: project.subtitle ?? "",
      description: project.description ?? "",
      longDescription: project.longDescription ?? "",
      category: project.category ?? "Full Stack",
      tags: Array.isArray(project.tags) ? project.tags : [],
      technologies: Array.isArray(project.technologies) ? project.technologies : [],
      featured: Boolean(project.featured),
      githubUrl: project.githubUrl ?? "",
      liveUrl: normalizedLiveUrl,
      role: project.role ?? "",
      timeline: project.timeline ?? "2026",
      architecture: Array.isArray(project.architecture) ? project.architecture : [],
      challenges: Array.isArray(project.challenges) ? project.challenges : [],
      features: Array.isArray(project.features) ? project.features : [],
      image: project.image || normalizedImages?.[0] || "/projects/default.webp",
      images: normalizedImages,
      stats: project.stats,
      order,
    };

    await upsertProjectRow(sql, fullProject);

    if (previousUrls.length > 0) {
      const allProjects = await getAllProjectsFresh();
      const referencedUrls = new Set<string>();
      for (const item of allProjects) {
        if (item.image) referencedUrls.add(item.image);
        for (const imgUrl of item.images ?? []) referencedUrls.add(imgUrl);
      }
      await cleanupOrphanedImages(previousUrls, referencedUrls);
    }

    return fullProject;
  }

  // Local JSON fallback for development without DATABASE_URL
  const data = readLocalJson();
  const fullProject: Project = {
    ...project,
    id,
    slug: baseSlug,
    liveUrl: normalizedLiveUrl,
    images: normalizedImages,
    image: project.image || normalizedImages?.[0] || "/projects/default.webp",
    order: normalizeOrder(project.order, data.projects.length + 1),
  };

  const existingIndex = data.projects.findIndex(
    (p) => p.id === id || p.slug === baseSlug
  );
  if (existingIndex >= 0) {
    data.projects[existingIndex] = fullProject;
  } else {
    data.projects.push(fullProject);
  }

  writeLocalJson(data);
  return fullProject;
}

export async function deleteProject(
  id: string
): Promise<{ deleted: boolean; slug?: string }> {
  const mode = getStorageMode();
  if (mode === "readonly-fallback") {
    throw new Error(
      "No hay base de datos configurada en Vercel. Agregá Neon Postgres desde Vercel Marketplace (variable DATABASE_URL) y redesplegá para eliminar proyectos."
    );
  }

  if (mode === "neon") {
    await ensureDatabaseReady();
    const sql = getSql();
    const rows = await sql`
      DELETE FROM portfolio_projects
      WHERE id = ${id}
      RETURNING slug, image, images
    `;
    if (rows.length === 0) {
      return { deleted: false };
    }

    const deletedRow = rows[0] as Record<string, unknown>;
    const candidateUrls: string[] = [];
    if (deletedRow.image) candidateUrls.push(String(deletedRow.image));
    candidateUrls.push(...parseArray<string>(deletedRow.images));

    if (candidateUrls.length > 0) {
      const remainingProjects = await getAllProjectsFresh();
      const referencedUrls = new Set<string>();
      for (const item of remainingProjects) {
        if (item.image) referencedUrls.add(item.image);
        for (const imgUrl of item.images ?? []) referencedUrls.add(imgUrl);
      }
      await cleanupOrphanedImages(candidateUrls, referencedUrls);
    }

    return { deleted: true, slug: String(deletedRow.slug) };
  }

  const data = readLocalJson();
  const target = data.projects.find((p) => p.id === id);
  if (!target) {
    return { deleted: false };
  }
  data.projects = data.projects.filter((p) => p.id !== id);
  writeLocalJson(data);
  return { deleted: true, slug: target.slug };
}

export async function saveLink(
  link: Omit<SocialLink, "id"> & { id?: string }
): Promise<SocialLink> {
  const mode = getStorageMode();
  if (mode === "readonly-fallback") {
    throw new Error(
      "No hay base de datos configurada en Vercel. Agregá Neon Postgres desde Vercel Marketplace (variable DATABASE_URL) y redesplegá para guardar enlaces."
    );
  }

  const id = link.id?.trim() || `link-${Date.now()}`;
  const fullLink: SocialLink = {
    ...link,
    id,
    highlight: Boolean(link.highlight),
  };

  if (mode === "neon") {
    await ensureDatabaseReady();
    const sql = getSql();
    const maxRows = await sql`
      SELECT COALESCE(MAX(sort_order), 0)::int AS max_order FROM portfolio_links
    `;
    const nextOrder = Number(maxRows[0]?.max_order ?? 0) + 1;
    await upsertLinkRow(sql, fullLink, nextOrder);
    return fullLink;
  }

  const data = readLocalJson();
  const existingIndex = data.links.findIndex((l) => l.id === id);
  if (existingIndex >= 0) {
    data.links[existingIndex] = fullLink;
  } else {
    data.links.push(fullLink);
  }

  writeLocalJson(data);
  return fullLink;
}

export async function deleteLink(id: string): Promise<boolean> {
  const mode = getStorageMode();
  if (mode === "readonly-fallback") {
    throw new Error(
      "No hay base de datos configurada en Vercel. Agregá Neon Postgres desde Vercel Marketplace (variable DATABASE_URL) y redesplegá para eliminar enlaces."
    );
  }

  if (mode === "neon") {
    await ensureDatabaseReady();
    const sql = getSql();
    const rows = await sql`
      DELETE FROM portfolio_links
      WHERE id = ${id}
      RETURNING id
    `;
    return rows.length > 0;
  }

  const data = readLocalJson();
  const initialLength = data.links.length;
  data.links = data.links.filter((l) => l.id !== id);
  if (data.links.length !== initialLength) {
    writeLocalJson(data);
    return true;
  }
  return false;
}

export async function saveExperience(
  experience: Omit<ExperienceItem, "id"> & { id?: string }
): Promise<ExperienceItem> {
  const mode = getStorageMode();
  if (mode === "readonly-fallback") {
    throw new Error(
      "No hay base de datos configurada en Vercel. Agregá Neon Postgres desde Vercel Marketplace (variable PORTAFOLIO_DATABASE_URL / DATABASE_URL) y redesplegá para guardar experiencias."
    );
  }

  const id = experience.id?.trim() || `exp-${Date.now()}`;
  const normalizedTechnologies =
    Array.isArray(experience.technologies) && experience.technologies.length > 0
      ? experience.technologies.map((t) => t.trim()).filter(Boolean)
      : undefined;
  const normalizedAchievements = Array.isArray(experience.achievements)
    ? experience.achievements.map((a) => a.trim()).filter(Boolean)
    : [];
  const normalizedReference = experience.reference?.trim() || undefined;

  if (mode === "neon") {
    await ensureDatabaseReady();
    const sql = getSql();

    let fallbackOrder = 1;
    if (
      experience.order === undefined ||
      experience.order === null ||
      Number.isNaN(experience.order)
    ) {
      const maxRows = await sql`
        SELECT COALESCE(MAX(sort_order), 0)::int AS max_order FROM portfolio_experiences
      `;
      fallbackOrder = Number(maxRows[0]?.max_order ?? 0) + 1;
    }
    const order = normalizeOrder(experience.order, fallbackOrder);

    const fullExperience: ExperienceItem = {
      id,
      role: experience.role.trim(),
      company: experience.company.trim(),
      location: experience.location?.trim() ?? "",
      period: experience.period?.trim() ?? "",
      type: experience.type?.trim() || "Laboral",
      description: experience.description?.trim() ?? "",
      achievements: normalizedAchievements,
      technologies: normalizedTechnologies,
      reference: normalizedReference,
      order,
    };

    await upsertExperienceRow(sql, fullExperience);
    return fullExperience;
  }

  // Local JSON fallback
  const data = readLocalJson();
  const list = Array.isArray(data.experiences)
    ? [...data.experiences]
    : [...defaultExperiences];

  const fullExperience: ExperienceItem = {
    id,
    role: experience.role.trim(),
    company: experience.company.trim(),
    location: experience.location?.trim() ?? "",
    period: experience.period?.trim() ?? "",
    type: experience.type?.trim() || "Laboral",
    description: experience.description?.trim() ?? "",
    achievements: normalizedAchievements,
    technologies: normalizedTechnologies,
    reference: normalizedReference,
    order: normalizeOrder(experience.order, list.length + 1),
  };

  const existingIndex = list.findIndex((item) => item.id === id);
  if (existingIndex >= 0) {
    list[existingIndex] = fullExperience;
  } else {
    list.push(fullExperience);
  }

  data.experiences = list;
  writeLocalJson(data);
  return fullExperience;
}

export async function deleteExperience(id: string): Promise<boolean> {
  const mode = getStorageMode();
  if (mode === "readonly-fallback") {
    throw new Error(
      "No hay base de datos configurada en Vercel. Agregá Neon Postgres desde Vercel Marketplace y redesplegá para eliminar experiencias."
    );
  }

  if (mode === "neon") {
    await ensureDatabaseReady();
    const sql = getSql();
    const rows = await sql`
      DELETE FROM portfolio_experiences
      WHERE id = ${id}
      RETURNING id
    `;
    return rows.length > 0;
  }

  const data = readLocalJson();
  const list = Array.isArray(data.experiences)
    ? [...data.experiences]
    : [...defaultExperiences];
  const initialLength = list.length;
  data.experiences = list.filter((item) => item.id !== id);
  if (data.experiences.length !== initialLength) {
    writeLocalJson(data);
    return true;
  }
  return false;
}
