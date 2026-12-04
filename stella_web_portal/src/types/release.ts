export interface PackArtifact {
  label: string;
  fileName: string;
  downloadUrl: string;
  size: number;
  sha256: string | null;
  downloadCount: number | null;
  updatedAt: string | null;
}

export interface PlatformArtifact {
  platform: 'windows' | 'android';
  variant: string;
  version: string;
  versionCode: number | null;
  fileName: string;
  downloadUrl: string;
  size: number;
  sha256: string | null;
  signingCertSha256?: string | null;
  downloadCount: number | null;
  updatedAt: string | null;
  manifestVerified: boolean;
  supplementalPacks: PackArtifact[];
}

export interface AnnouncementItem {
  id: string;
  date: string;
  title: string;
  type: string;
  content: string;
}

export interface StellaProgressStats {
  clientGameVersion: string;
  tableStrings: number;
  storyDialogues: number;
  totalStrings: number;
  bundlesPatched: number;
  texturesPatched: number;
}

export interface PortalReleaseData {
  schema: number;
  repository: string;
  tagName: string;
  releaseName: string;
  htmlUrl: string;
  publishedAt: string | null;
  lastUpdatedAt: string | null;
  syncedAt: string;
  releaseBody: string;
  displayVersion: string;
  windows: PlatformArtifact;
  android: PlatformArtifact;
  announcements: AnnouncementItem[];
  stats: StellaProgressStats;
}

export type SyncSource = 'live' | 'cached' | 'snapshot';

export interface SyncState {
  status: 'loading' | 'ready' | 'error';
  source: SyncSource;
  syncing: boolean;
  data: PortalReleaseData | null;
  lastCheckedAt: string | null;
  errorMessage: string | null;
  notModified: boolean;
}

export interface GitHubApiAsset {
  name: string;
  size: number;
  download_count?: number;
  updated_at?: string;
  browser_download_url: string;
  digest?: string | null;
}

export interface GitHubApiRelease {
  tag_name: string;
  name?: string;
  html_url?: string;
  published_at?: string;
  prerelease?: boolean;
  draft?: boolean;
  body?: string;
  assets?: GitHubApiAsset[];
}

export interface AndroidChannelJson {
  platform?: string;
  variant?: string;
  application_id?: string;
  version_name?: string;
  version_code?: number;
  apk_name?: string;
  apk_url?: string;
  size?: number;
  sha256?: string;
  signing_cert_sha256?: string;
}

export interface NotificationsFeedJson {
  version?: string;
  updated_at?: string;
  announcements?: Array<{
    id?: string;
    date?: string;
    title?: string;
    type?: string;
    content?: string;
  }>;
}
