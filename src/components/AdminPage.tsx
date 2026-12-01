import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  FileJson,
  Link2,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  Swords,
  Trash2,
  Upload,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { TOURNAMENT_CONFIG } from '../config/tournament';
import type {
  AdminStatusResponse,
  RegistrationStatus,
  TeamRegistrationRecord,
  TutorialVideoConfig,
} from '../types/tournament';
import { AdminMatchManager } from './AdminMatchManager';
import type { AppRoute } from './Navbar';
import { TutorialVideoPlayer } from './TutorialVideoPlayer';

interface AdminPageProps {
  onNavigate: (route: AppRoute) => void;
}

type StatusFilter = 'all' | RegistrationStatus;
type AdminTab = 'teams' | 'matches' | 'video';

export function AdminPage({ onNavigate }: AdminPageProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [adminStatus, setAdminStatus] = useState<AdminStatusResponse>({
    configured: true,
    source: 'none',
  });

  // Token held strictly in JS/React memory (never localStorage or sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [adminEmailDisplay, setAdminEmailDisplay] = useState<string>('');

  // Login / Initial Claim form fields — always start completely empty
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [registrations, setRegistrations] = useState<TeamRegistrationRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [selectedTeam, setSelectedTeam] = useState<TeamRegistrationRecord | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportingJson, setExportingJson] = useState(false);
  const [downloadingProject, setDownloadingProject] = useState(false);

  // Admin navigation tab & tutorial video management state
  const [activeTab, setActiveTab] = useState<AdminTab>('teams');
  const [tutorialVideo, setTutorialVideo] = useState<TutorialVideoConfig | null>(null);
  const [videoTitle, setVideoTitle] = useState('How to Register Your Squad');
  const [videoDescription, setVideoDescription] = useState(
    'Watch this step-by-step video guide to complete your GAMING SOBUJ 2M team registration.',
  );
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoUploadProgress, setVideoUploadProgress] = useState<number | null>(null);
  const [videoSaving, setVideoSaving] = useState(false);
  const [videoMessage, setVideoMessage] = useState('');
  const [videoError, setVideoError] = useState('');
  const [confirmRemoveVideo, setConfirmRemoveVideo] = useState(false);

  const checkAdminStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch('/api/admin/status');
      if (res.ok) {
        const data = (await res.json()) as AdminStatusResponse;
        setAdminStatus(data);
      }
    } catch {
      // keep default state
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkAdminStatus();
  }, [checkAdminStatus]);

  const fetchRegistrations = useCallback(
    async (token: string, silent = false) => {
      if (!silent) {
        setDataLoading(true);
      }
      setDashboardError('');
      try {
        const res = await fetch('/api/admin/registrations', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (res.status === 401) {
          setAuthToken(null);
          setAdminEmailDisplay('');
          setAuthError('Session expired. Please log in again.');
          return;
        }
        const data = (await res.json()) as {
          registrations?: TeamRegistrationRecord[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load registrations.');
        }
        setRegistrations(data.registrations ?? []);
      } catch (err) {
        setDashboardError(
          err instanceof Error ? err.message : 'Unable to load tournament registrations.',
        );
      } finally {
        if (!silent) {
          setDataLoading(false);
        }
      }
    },
    [],
  );

  const fetchTutorialVideo = useCallback(async () => {
    try {
      const res = await fetch('/api/tutorial-video');
      if (res.ok) {
        const data = (await res.json()) as { video?: TutorialVideoConfig };
        if (data.video) {
          setTutorialVideo(data.video);
          setVideoTitle(data.video.title || 'How to Register Your Squad');
          setVideoDescription(data.video.description || '');
          setVideoUrlInput(data.video.sourceType === 'url' ? data.video.videoUrl : '');
        }
      }
    } catch {
      // ignore initial video load errors
    }
  }, []);

  // Auto-sync registrations every 10 seconds while authenticated
  useEffect(() => {
    if (!authToken) {
      return;
    }
    void fetchRegistrations(authToken);
    void fetchTutorialVideo();
    const intervalId = window.setInterval(() => {
      void fetchRegistrations(authToken, true);
    }, 10_000);
    return () => window.clearInterval(intervalId);
  }, [authToken, fetchRegistrations, fetchTutorialVideo]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setAuthError('Please enter both Admin Email and Admin Password.');
      return;
    }

    if (!adminStatus.configured) {
      if (password.length < 8) {
        setAuthError('Admin Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      const endpoint = adminStatus.configured ? '/api/admin/login' : '/api/admin/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      const data = (await res.json()) as {
        token?: string;
        email?: string;
        error?: string;
      };

      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Authentication failed.');
      }

      setAuthToken(data.token);
      setAdminEmailDisplay(data.email || trimmedEmail);
      setAdminStatus({ configured: true, source: adminStatus.source === 'env' ? 'env' : 'database' });
      setEmail('');
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleStatusUpdate = async (id: string, nextStatus: RegistrationStatus) => {
    if (!authToken) {
      return;
    }
    setActionBusyId(id);
    setDashboardError('');
    try {
      const res = await fetch(`/api/admin/registrations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (res.status === 401) {
        setAuthToken(null);
        return;
      }

      const data = (await res.json()) as {
        registration?: TeamRegistrationRecord;
        error?: string;
      };
      if (!res.ok || !data.registration) {
        throw new Error(data.error || 'Could not update registration status.');
      }

      setRegistrations((prev) =>
        prev.map((item) => (item.id === id ? data.registration! : item)),
      );
      if (selectedTeam?.id === id) {
        setSelectedTeam(data.registration);
      }
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!authToken) {
      return;
    }
    setActionBusyId(id);
    setDashboardError('');
    try {
      const res = await fetch(`/api/admin/registrations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.status === 401) {
        setAuthToken(null);
        return;
      }

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || 'Failed to delete registration.');
      }

      setRegistrations((prev) => prev.filter((item) => item.id !== id));
      if (selectedTeam?.id === id) {
        setSelectedTeam(null);
      }
      setDeleteConfirmId(null);
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Could not delete registration.');
    } finally {
      setActionBusyId(null);
    }
  };

  const triggerAuthenticatedDownload = async (endpoint: string, filename: string) => {
    if (!authToken) {
      return;
    }
    const res = await fetch(endpoint, {
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    });
    if (res.status === 401) {
      setAuthToken(null);
      throw new Error('Session expired. Please log in again.');
    }
    if (!res.ok) {
      let errMsg = `Download failed (${res.status}).`;
      try {
        const errData = (await res.json()) as { error?: string };
        if (errData.error) {
          errMsg = errData.error;
        }
      } catch {
        // ignore non-JSON error body
      }
      throw new Error(errMsg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = async () => {
    if (!authToken) {
      return;
    }
    setExporting(true);
    setDashboardError('');
    try {
      await triggerAuthenticatedDownload(
        '/api/admin/export',
        'gaming-sobuj-2m-registrations.csv',
      );
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportJson = async () => {
    if (!authToken) {
      return;
    }
    setExportingJson(true);
    setDashboardError('');
    try {
      await triggerAuthenticatedDownload(
        '/api/admin/export-json',
        'gaming-sobuj-2m-registrations.json',
      );
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'JSON export failed.');
    } finally {
      setExportingJson(false);
    }
  };

  const handleDownloadProject = async () => {
    if (!authToken) {
      return;
    }
    setDownloadingProject(true);
    setDashboardError('');
    try {
      await triggerAuthenticatedDownload(
        '/api/admin/download-project',
        'gaming-sobuj-2m-website.zip',
      );
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Project download failed.');
    } finally {
      setDownloadingProject(false);
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setAdminEmailDisplay('');
    setRegistrations([]);
    setSelectedTeam(null);
    setDeleteConfirmId(null);
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setVideoError('');
    setVideoMessage('');
    setActiveTab('teams');
  };

  const handleVideoFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !authToken) {
      return;
    }
    setVideoError('');
    setVideoMessage('');

    const allowedTypes = ['video/mp4', 'video/x-m4v', 'video/webm', 'video/quicktime'];
    const lowerName = file.name.toLowerCase();
    const hasAllowedExt =
      lowerName.endsWith('.mp4') || lowerName.endsWith('.webm') || lowerName.endsWith('.mov');
    if (!allowedTypes.includes(file.type) && !hasAllowedExt) {
      setVideoError('Please select an MP4, WebM, or MOV video file.');
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setVideoError('Video file must be 100 MB or smaller.');
      return;
    }

    const effectiveContentType = allowedTypes.includes(file.type)
      ? file.type
      : 'application/octet-stream';

    if (file.size > 10 * 1024 * 1024) {
      const chunkSize = 8 * 1024 * 1024;
      const totalChunks = Math.ceil(file.size / chunkSize);
      const uploadId = crypto.randomUUID();
      setVideoUploadProgress(0);

      try {
        for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
          const start = chunkIndex * chunkSize;
          const end = Math.min(file.size, start + chunkSize);
          const chunkBlob = file.slice(start, end);

          const chunkRes = await fetch('/api/admin/tutorial-video/upload-chunk', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${authToken}`,
              'Content-Type': 'application/octet-stream',
              'X-Upload-Id': uploadId,
              'X-Chunk-Index': String(chunkIndex),
              'X-Total-Chunks': String(totalChunks),
            },
            body: chunkBlob,
          });

          if (chunkRes.status === 401) {
            setAuthToken(null);
            setVideoUploadProgress(null);
            return;
          }

          if (!chunkRes.ok) {
            let msg = `Chunk upload failed (${chunkRes.status}).`;
            try {
              const errJson = (await chunkRes.json()) as { error?: string };
              if (errJson.error) {
                msg = errJson.error;
              }
            } catch {
              // ignore non-JSON error
            }
            throw new Error(msg);
          }

          setVideoUploadProgress(Math.round(((chunkIndex + 1) / totalChunks) * 95));
        }

        const completeRes = await fetch('/api/admin/tutorial-video/upload-complete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            uploadId,
            totalChunks,
            fileName: file.name,
            contentType: effectiveContentType,
            title: videoTitle.trim(),
            description: videoDescription.trim(),
          }),
        });

        const completeData = (await completeRes.json()) as {
          video?: TutorialVideoConfig;
          error?: string;
        };
        if (!completeRes.ok || !completeData.video) {
          throw new Error(completeData.error || 'Could not finalize video upload.');
        }

        setTutorialVideo(completeData.video);
        setVideoUrlInput('');
        setVideoMessage('Registration guide video uploaded and published successfully.');
      } catch (err) {
        setVideoError(err instanceof Error ? err.message : 'Video upload failed.');
      } finally {
        setVideoUploadProgress(null);
      }
      return;
    }

    setVideoUploadProgress(0);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/tutorial-video/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
    xhr.setRequestHeader('Content-Type', effectiveContentType);
    xhr.setRequestHeader('X-Video-Title', encodeURIComponent(videoTitle.trim()));
    xhr.setRequestHeader('X-Video-Description', encodeURIComponent(videoDescription.trim()));
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setVideoUploadProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      setVideoUploadProgress(null);
      try {
        const data = JSON.parse(xhr.responseText) as {
          video?: TutorialVideoConfig;
          error?: string;
        };
        if (xhr.status === 401) {
          setAuthToken(null);
          return;
        }
        if (xhr.status < 200 || xhr.status >= 300 || !data.video) {
          setVideoError(data.error || 'Video upload failed.');
          return;
        }
        setTutorialVideo(data.video);
        setVideoUrlInput('');
        setVideoMessage('Registration guide video uploaded and published successfully.');
      } catch {
        setVideoError(`Upload failed (status ${xhr.status}). Please try again.`);
      }
    };

    xhr.onerror = () => {
      setVideoUploadProgress(null);
      setVideoError('Network error occurred while uploading the video.');
    };

    xhr.send(file);
  };

  const handleSaveVideoDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      return;
    }
    setVideoError('');
    setVideoMessage('');
    setVideoSaving(true);
    try {
      const res = await fetch('/api/admin/tutorial-video', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title: videoTitle.trim(),
          description: videoDescription.trim(),
          videoUrl: videoUrlInput.trim(),
        }),
      });
      if (res.status === 401) {
        setAuthToken(null);
        return;
      }
      const data = (await res.json()) as { video?: TutorialVideoConfig; error?: string };
      if (!res.ok || !data.video) {
        throw new Error(data.error || 'Could not update registration video.');
      }
      setTutorialVideo(data.video);
      setVideoMessage('Registration video settings saved.');
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Failed to save video settings.');
    } finally {
      setVideoSaving(false);
    }
  };

  const handleRemoveVideo = async () => {
    if (!authToken) {
      return;
    }
    setVideoError('');
    setVideoMessage('');
    setVideoSaving(true);
    try {
      const res = await fetch('/api/admin/tutorial-video', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setAuthToken(null);
        return;
      }
      const data = (await res.json()) as { video?: TutorialVideoConfig; error?: string };
      if (!res.ok || !data.video) {
        throw new Error(data.error || 'Could not remove video.');
      }
      setTutorialVideo(data.video);
      setVideoUrlInput('');
      setConfirmRemoveVideo(false);
      setVideoMessage('Registration guide video removed.');
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Failed to remove video.');
    } finally {
      setVideoSaving(false);
    }
  };

  // Unauthenticated View: Admin Login Page
  if (!authToken) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-white/10 bg-[#101015] p-7 sm:p-9">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] text-amber-400 uppercase">
                Protected Access
              </p>
              <h1 className="font-display text-2xl font-bold tracking-wide text-white">
                {statusLoading
                  ? 'Admin Login'
                  : adminStatus.configured
                    ? 'Admin Login'
                    : 'Admin Account Setup'}
              </h1>
            </div>
          </div>

          {!statusLoading && !adminStatus.configured && (
            <div className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
              No admin account has been configured yet. Enter the Admin Email and Admin Password
              you want to establish for this tournament dashboard. Once set, setup locks
              permanently.
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-950/40 px-3.5 py-3 text-xs text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} autoComplete="off" className="space-y-5">
            <div>
              <label htmlFor="adminEmail" className="block text-sm font-medium text-neutral-200">
                Admin Email
              </label>
              <input
                id="adminEmail"
                name="adminEmail"
                type="email"
                required
                autoComplete="off"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setAuthError('');
                }}
                placeholder="............................"
                className="mt-2 block w-full rounded-lg border border-white/15 bg-[#08080A] px-4 py-3 text-sm text-white placeholder-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>

            <div>
              <label htmlFor="adminPassword" className="block text-sm font-medium text-neutral-200">
                Admin Password
              </label>
              <div className="relative mt-2">
                <input
                  id="adminPassword"
                  name="adminPassword"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setAuthError('');
                  }}
                  placeholder="............................"
                  className="block w-full rounded-lg border border-white/15 bg-[#08080A] px-4 py-3 pr-11 text-sm text-white placeholder-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center px-3.5 text-neutral-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {!statusLoading && !adminStatus.configured && (
              <div>
                <label
                  htmlFor="confirmAdminPassword"
                  className="block text-sm font-medium text-neutral-200"
                >
                  Confirm Admin Password
                </label>
                <input
                  id="confirmAdminPassword"
                  name="confirmAdminPassword"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setAuthError('');
                  }}
                  placeholder="............................"
                  className="mt-2 block w-full rounded-lg border border-white/15 bg-[#08080A] px-4 py-3 text-sm text-white placeholder-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting || statusLoading}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-5 py-3 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60 transition-all cursor-pointer"
            >
              {authSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>{adminStatus.configured ? 'Login' : 'Create Admin Account & Login'}</span>
              )}
            </button>
          </form>

          <div className="mt-6 border-t border-white/10 pt-4 text-center">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="text-xs font-medium text-neutral-400 hover:text-white transition-colors cursor-pointer"
            >
              Return to {TOURNAMENT_CONFIG.brandName} Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Filter logic on Admin Dashboard
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredTeams = registrations.filter((team) => {
    const matchesStatus = statusFilter === 'all' || team.status === statusFilter;
    if (!matchesStatus) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      team.teamName.toLowerCase().includes(normalizedQuery) ||
      team.leaderName.toLowerCase().includes(normalizedQuery) ||
      team.leaderPhone.toLowerCase().includes(normalizedQuery) ||
      team.division.toLowerCase().includes(normalizedQuery) ||
      team.district.toLowerCase().includes(normalizedQuery) ||
      team.id.toLowerCase().includes(normalizedQuery) ||
      team.players.some(
        (p) =>
          p.playerName.toLowerCase().includes(normalizedQuery) ||
          p.inGameName.toLowerCase().includes(normalizedQuery) ||
          p.uid.toLowerCase().includes(normalizedQuery) ||
          p.role.toLowerCase().includes(normalizedQuery),
      )
    );
  });

  const totalCount = registrations.length;
  const pendingCount = registrations.filter((r) => r.status === 'pending').length;
  const approvedCount = registrations.filter((r) => r.status === 'approved').length;
  const rejectedCount = registrations.filter((r) => r.status === 'rejected').length;

  const formatDateTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
      {/* Dashboard Top Header */}
      <div className="flex flex-col gap-4 border-b border-white/10 pb-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-amber-400 uppercase">
            {TOURNAMENT_CONFIG.brandName} · Admin Console
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Registered Teams Dashboard
          </h1>
          <p className="mt-1 text-xs text-neutral-400">
            Signed in as <span className="font-mono text-neutral-200">{adminEmailDisplay}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void fetchRegistrations(authToken)}
            disabled={dataLoading}
            className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-neutral-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadProject}
            disabled={downloadingProject}
            className="inline-flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {downloadingProject ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileArchive className="h-3.5 w-3.5" />
            )}
            <span>{downloadingProject ? 'Preparing ZIP...' : 'Download Project ZIP'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            disabled={exportingJson || registrations.length === 0}
            className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-neutral-200 hover:bg-white/10 disabled:opacity-50 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>{exportingJson ? 'Exporting...' : 'Export JSON'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting || registrations.length === 0}
            className="inline-flex items-center gap-2 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-4 py-2.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-md border border-red-500/30 bg-red-950/30 px-4 py-2.5 text-xs font-semibold text-red-200 hover:bg-red-950/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Dashboard Workspace Switcher */}
      <div className="mt-6 flex flex-wrap items-center gap-2 border-b border-white/10 pb-4">
        <button
          type="button"
          onClick={() => setActiveTab('teams')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'teams'
              ? 'bg-orange-600 text-white'
              : 'border border-white/10 bg-[#101015] text-neutral-300 hover:text-white'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Registered Teams ({totalCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('matches')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'matches'
              ? 'bg-orange-600 text-white'
              : 'border border-white/10 bg-[#101015] text-neutral-300 hover:text-white'
          }`}
        >
          <Swords className="h-4 w-4" />
          <span>Match Management</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('video')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'video'
              ? 'bg-orange-600 text-white'
              : 'border border-white/10 bg-[#101015] text-neutral-300 hover:text-white'
          }`}
        >
          <Video className="h-4 w-4" />
          <span>Registration Guide Video</span>
        </button>
      </div>

      {activeTab === 'matches' && (
        <AdminMatchManager
          authToken={authToken}
          registrations={registrations}
          onAuthExpired={handleLogout}
        />
      )}

      {activeTab === 'video' && (
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-xl border border-white/10 bg-[#101015] p-6">
              <h2 className="font-display text-2xl font-bold tracking-wide text-white">
                Upload How-to-Register Video
              </h2>
              <p className="mt-1 text-sm text-neutral-400">
                Upload an MP4, WebM, or MOV tutorial file directly from your device (up to 100 MB)
                or connect a YouTube / HTTPS video link. Once uploaded, it appears automatically on
                the website and registration page.
              </p>

              {videoError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{videoError}</span>
                </div>
              )}

              {videoMessage && (
                <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{videoMessage}</span>
                </div>
              )}

              <div className="mt-5 rounded-xl border border-dashed border-amber-500/35 bg-[#0A0A0E] p-5">
                <p className="text-sm font-semibold text-white">Direct Video File Upload</p>
                <p className="mt-1 text-xs text-neutral-400">
                  Recommended: MP4 or WebM screen recording showing how teams fill out Step 1 &amp;
                  Step 2.
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <label
                    htmlFor="admin-video-upload"
                    className={`inline-flex items-center gap-2 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-white transition-all cursor-pointer ${
                      videoUploadProgress !== null ? 'opacity-60 pointer-events-none' : 'hover:brightness-110'
                    }`}
                  >
                    {videoUploadProgress !== null ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>
                      {videoUploadProgress !== null
                        ? `Uploading (${videoUploadProgress}%)...`
                        : 'Upload Video File'}
                    </span>
                  </label>
                  <input
                    id="admin-video-upload"
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={handleVideoFileUpload}
                    className="sr-only"
                  />

                  {tutorialVideo?.sourceType === 'upload' && tutorialVideo.fileName && (
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-xs text-amber-300">
                        Current file: {tutorialVideo.fileName}
                      </span>
                      <a
                        href={tutorialVideo.videoUrl}
                        download={tutorialVideo.fileName}
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-white/10 transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download Video</span>
                      </a>
                    </div>
                  )}
                </div>

                {videoUploadProgress !== null && (
                  <div className="mt-4">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full bg-gradient-to-r from-red-500 via-orange-500 to-amber-400 transition-all duration-150"
                        style={{ width: `${videoUploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleSaveVideoDetails} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="videoTitleInput"
                    className="block text-xs font-semibold text-neutral-300"
                  >
                    Video Title
                  </label>
                  <input
                    id="videoTitleInput"
                    type="text"
                    maxLength={120}
                    value={videoTitle}
                    onChange={(e) => setVideoTitle(e.target.value)}
                    placeholder="How to Register Your Squad"
                    className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                  />
                </div>

                <div>
                  <label
                    htmlFor="videoDescriptionInput"
                    className="block text-xs font-semibold text-neutral-300"
                  >
                    Video Description
                  </label>
                  <textarea
                    id="videoDescriptionInput"
                    rows={2}
                    maxLength={300}
                    value={videoDescription}
                    onChange={(e) => setVideoDescription(e.target.value)}
                    placeholder="Short instructions below the video player"
                    className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                  />
                </div>

                <div>
                  <label
                    htmlFor="videoUrlInput"
                    className="block text-xs font-semibold text-neutral-300"
                  >
                    Or Paste External HTTPS / YouTube Video URL (Optional)
                  </label>
                  <div className="relative mt-1.5">
                    <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                    <input
                      id="videoUrlInput"
                      type="url"
                      value={videoUrlInput}
                      onChange={(e) => setVideoUrlInput(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="block w-full rounded-lg border border-white/15 bg-[#08080A] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={videoSaving}
                    className="inline-flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/15 px-5 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {videoSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    <span>Save Video Settings</span>
                  </button>

                  {tutorialVideo && tutorialVideo.sourceType !== 'none' && (
                    <div>
                      {confirmRemoveVideo ? (
                        <div className="inline-flex items-center gap-2">
                          <span className="text-xs text-red-300">Remove video?</span>
                          <button
                            type="button"
                            disabled={videoSaving}
                            onClick={() => void handleRemoveVideo()}
                            className="rounded bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveVideo(false)}
                            className="rounded border border-white/15 px-3 py-1.5 text-xs text-neutral-300 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveVideo(true)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-red-500/30 bg-red-950/30 px-3.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-950/60 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove Video</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </form>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs font-semibold tracking-wider text-neutral-400 uppercase">
              Live Preview on Website
            </p>
            <TutorialVideoPlayer video={tutorialVideo} />
          </div>
        </div>
      )}

      {activeTab === 'teams' && (
        <>
      {/* KPI Metrics Row */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#101015] p-5">
          <p className="text-xs font-medium text-neutral-400">Total Registered Teams</p>
          <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
            {totalCount}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101015] p-5">
          <p className="text-xs font-medium text-neutral-400">Pending Review</p>
          <p className="mt-2 font-display text-3xl font-bold text-amber-400 tabular-nums">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101015] p-5">
          <p className="text-xs font-medium text-neutral-400">Approved Teams</p>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-400 tabular-nums">
            {approvedCount}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101015] p-5">
          <p className="text-xs font-medium text-neutral-400">Rejected Teams</p>
          <p className="mt-2 font-display text-3xl font-bold text-red-400 tabular-nums">
            {rejectedCount}
          </p>
        </div>
      </div>

      {/* Search and Status Filter Controls */}
      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by team name, leader, or UID..."
            aria-label="Search registered teams"
            className="block w-full rounded-lg border border-white/15 bg-[#101015] py-2.5 pl-10 pr-4 text-sm text-white placeholder-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#101015] p-1">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((statusKey) => (
            <button
              key={statusKey}
              type="button"
              onClick={() => setStatusFilter(statusKey)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === statusKey
                  ? 'bg-orange-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {statusKey}
            </button>
          ))}
        </div>
      </div>

      {dashboardError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <span>{dashboardError}</span>
        </div>
      )}

      {/* Teams Table */}
      <div className="mt-6 overflow-hidden rounded-xl border border-white/10 bg-[#101015]">
        {dataLoading && registrations.length === 0 ? (
          <div className="flex items-center justify-center gap-3 py-16 text-sm text-neutral-400">
            <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
            <span>Loading registered teams...</span>
          </div>
        ) : filteredTeams.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="font-display text-2xl font-bold text-white">No Registrations Found</p>
            <p className="mt-1.5 text-sm text-neutral-400">
              {registrations.length === 0
                ? 'Teams submitted through the registration form will appear here automatically.'
                : 'No teams match your current search query or status filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-[#0B0B0F] text-xs font-semibold tracking-wider text-neutral-400 uppercase">
                  <th className="px-4 py-3.5">Team</th>
                  <th className="px-4 py-3.5">Leader &amp; Phone</th>
                  <th className="px-4 py-3.5">Division / District</th>
                  <th className="px-4 py-3.5">Squad of 6</th>
                  <th className="px-4 py-3.5">Registered At</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredTeams.map((team) => {
                  const busy = actionBusyId === team.id;
                  return (
                    <tr
                      key={team.id}
                      className="transition-colors hover:bg-white/[0.03]"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <img
                            src={team.teamLogo}
                            alt={`${team.teamName} logo`}
                            className="h-10 w-10 shrink-0 rounded-lg border border-white/15 object-cover bg-black"
                          />
                          <div>
                            <button
                              type="button"
                              onClick={() => setSelectedTeam(team)}
                              className="font-semibold text-white hover:text-amber-400 transition-colors text-left cursor-pointer"
                            >
                              {team.teamName}
                            </button>
                            <p className="font-mono text-xs text-neutral-400 tabular-nums">
                              {team.id}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-medium text-neutral-100">{team.leaderName}</p>
                        <p className="font-mono text-xs text-neutral-400 tabular-nums">
                          {team.leaderPhone}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-neutral-100">{team.district}</p>
                        <p className="text-xs text-neutral-400">{team.division}</p>
                      </td>

                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => setSelectedTeam(team)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>
                            View{' '}
                            {
                              team.players.filter(
                                (p) => p.playerName || p.inGameName || p.uid || p.dob || p.role,
                              ).length
                            }{' '}
                            Players
                          </span>
                        </button>
                      </td>

                      <td className="px-4 py-3.5 font-mono text-xs text-neutral-300 tabular-nums whitespace-nowrap">
                        {formatDateTime(team.createdAt)}
                      </td>

                      <td className="px-4 py-3.5">
                        {team.status === 'approved' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                            <Check className="h-3.5 w-3.5" />
                            <span>Approved</span>
                          </span>
                        )}
                        {team.status === 'rejected' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Rejected</span>
                          </span>
                        )}
                        {team.status === 'pending' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                            <Clock className="h-3.5 w-3.5" />
                            <span>Pending</span>
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        {deleteConfirmId === team.id ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-xs text-red-300">Delete?</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDelete(team.id)}
                              className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="rounded border border-white/15 px-2.5 py-1 text-xs text-neutral-300 hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busy || team.status === 'approved'}
                              onClick={() => void handleStatusUpdate(team.id, 'approved')}
                              title="Approve registration"
                              className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busy || team.status === 'rejected'}
                              onClick={() => void handleStatusUpdate(team.id, 'rejected')}
                              title="Reject registration"
                              className="rounded border border-orange-500/30 bg-orange-500/10 px-2.5 py-1.5 text-xs font-semibold text-orange-300 hover:bg-orange-500/20 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setDeleteConfirmId(team.id)}
                              aria-label={`Delete ${team.teamName}`}
                              title="Delete registration"
                              className="rounded border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/20 disabled:opacity-35 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {/* Complete Team Details Modal */}
      {selectedTeam && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="team-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#101015] p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
              <div className="flex items-center gap-4">
                <img
                  src={selectedTeam.teamLogo}
                  alt={`${selectedTeam.teamName} logo`}
                  className="h-16 w-16 rounded-xl border border-white/15 object-cover bg-black"
                />
                <div>
                  <p className="font-mono text-xs text-amber-400 tabular-nums">
                    {selectedTeam.id}
                  </p>
                  <h2
                    id="team-modal-title"
                    className="font-display text-3xl font-bold text-white"
                  >
                    {selectedTeam.teamName}
                  </h2>
                  <p className="text-sm text-neutral-400">
                    {selectedTeam.district}, {selectedTeam.division}
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close team details"
                onClick={() => setSelectedTeam(null)}
                className="rounded-lg border border-white/15 bg-white/5 p-2 text-neutral-300 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-white/10 bg-[#0B0B0F] p-3.5">
                <p className="text-xs text-neutral-400">Team Leader</p>
                <p className="mt-1 text-sm font-semibold text-white">{selectedTeam.leaderName}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#0B0B0F] p-3.5">
                <p className="text-xs text-neutral-400">Leader Phone</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                  {selectedTeam.leaderPhone}
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#0B0B0F] p-3.5">
                <p className="text-xs text-neutral-400">Registered At</p>
                <p className="mt-1 font-mono text-xs font-medium text-neutral-200 tabular-nums">
                  {formatDateTime(selectedTeam.createdAt)}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <h3 className="text-sm font-semibold text-white">
                Player Details (All 6 Squad Slots)
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {Array.from({ length: 6 }, (_, idx) => {
                  const player = selectedTeam.players[idx];
                  const slotLabel = `0${idx + 1}`;
                  const hasAnyData = Boolean(
                    player &&
                      (player.playerName ||
                        player.inGameName ||
                        player.uid ||
                        player.dob ||
                        player.role),
                  );

                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-white/10 bg-[#0B0B0F] p-4"
                    >
                      <div className="flex items-center justify-between border-b border-white/10 pb-2">
                        <span className="font-mono text-xs font-semibold text-amber-400 uppercase tabular-nums">
                          Player {slotLabel}
                        </span>
                        <span className="text-xs font-medium text-neutral-300">
                          {hasAnyData ? player?.role || '—' : 'Optional · Empty'}
                        </span>
                      </div>

                      {!hasAnyData ? (
                        <p className="mt-3 text-xs text-neutral-500">
                          No player registered in optional slot {slotLabel}.
                        </p>
                      ) : (
                        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
                          <div>
                            <dt className="text-neutral-500">Player Name</dt>
                            <dd className="mt-0.5 font-medium text-white">
                              {player?.playerName || '—'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-neutral-500">In-Game Name</dt>
                            <dd className="mt-0.5 font-medium text-white">
                              {player?.inGameName || '—'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-neutral-500">UID</dt>
                            <dd className="mt-0.5 font-mono text-amber-300 tabular-nums">
                              {player?.uid || '—'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-neutral-500">Date of Birth</dt>
                            <dd className="mt-0.5 font-mono text-neutral-200 tabular-nums">
                              {player?.dob || '—'}
                            </dd>
                          </div>
                          <div className="col-span-2">
                            <dt className="text-neutral-500">Player Role</dt>
                            <dd className="mt-0.5 font-medium text-orange-300">
                              {player?.role || '—'}
                            </dd>
                          </div>
                        </dl>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
              <div className="text-xs font-medium text-neutral-400">
                Current Status:{' '}
                <span className="font-semibold uppercase text-white">{selectedTeam.status}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={actionBusyId === selectedTeam.id || selectedTeam.status === 'approved'}
                  onClick={() => void handleStatusUpdate(selectedTeam.id, 'approved')}
                  className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                >
                  Approve Team
                </button>
                <button
                  type="button"
                  disabled={actionBusyId === selectedTeam.id || selectedTeam.status === 'rejected'}
                  onClick={() => void handleStatusUpdate(selectedTeam.id, 'rejected')}
                  className="rounded-md bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-500 disabled:opacity-40 cursor-pointer"
                >
                  Reject Team
                </button>
                <button
                  type="button"
                  disabled={actionBusyId === selectedTeam.id}
                  onClick={() => void handleDelete(selectedTeam.id)}
                  className="rounded-md border border-red-500/40 bg-red-950/50 px-4 py-2 text-xs font-bold text-red-200 hover:bg-red-900/60 cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
