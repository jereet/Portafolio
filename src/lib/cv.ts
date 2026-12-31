import type { SocialLink } from "@/types";

export const LEGACY_LOCAL_CV_PATH = "/cv/CV_Jeremias_FullStack.pdf";

export const DEFAULT_CV_URL =
  "https://drive.google.com/file/d/1y2whtFDhxuHHdwMsR5FFuM7qrWSlaL7Y/view?usp=sharing";

export function resolveCvUrl(links?: SocialLink[]): string {
  const cvLink = links?.find(
    (link) => link.id === "link-cv" || link.icon === "file-text"
  );

  const candidate = cvLink?.url?.trim();
  if (!candidate || candidate === LEGACY_LOCAL_CV_PATH) {
    return DEFAULT_CV_URL;
  }

  return candidate;
}
