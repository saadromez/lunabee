import { app, BrowserWindow, ipcMain } from 'electron';
import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { URL } from 'url';

// Repository details for saadromez/lunabee
const GITHUB_REPO_OWNER = 'saadromez';
const GITHUB_REPO_NAME = 'lunabee';

export interface UpdateInfo {
  version: string;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string;
  downloadUrl: string;
  fileSize: number;
  fileName: string;
}

export interface CheckUpdateResult {
  success: boolean;
  updateAvailable: boolean;
  currentVersion: string;
  updateInfo?: UpdateInfo;
  message: string;
}

// Compare semantic version strings: returns 1 if v1 > v2, -1 if v1 < v2, 0 if equal
function semverCompare(v1: string, v2: string): number {
  const clean = (v: string) => (v || '').replace(/^v/i, '').trim().split('-')[0];
  const parts1 = clean(v1).split('.').map(n => parseInt(n, 10) || 0);
  const parts2 = clean(v2).split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(parts1.length, parts2.length);

  for (let i = 0; i < len; i++) {
    const p1 = parts1[i] || 0;
    const p2 = parts2[i] || 0;
    if (p1 > p2) return 1;
    if (p1 < p2) return -1;
  }
  return 0;
}

// Fetch GitHub Releases with safe timeout and sanitized response
function fetchGitHubReleases(): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const options: https.RequestOptions = {
      hostname: 'api.github.com',
      path: `/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`,
      method: 'GET',
      headers: {
        'User-Agent': 'LunaPOS-Desktop-Client',
        'Accept': 'application/vnd.github.v3+json'
      },
      timeout: 15000
    };

    const req = https.request(options, (res) => {
      if (res.statusCode === 404) {
        return resolve([]);
      }

      if (res.statusCode && res.statusCode >= 400) {
        return reject(new Error(`Update service returned code ${res.statusCode}`));
      }

      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve(Array.isArray(parsed) ? parsed : []);
        } catch {
          resolve([]);
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Update server request timed out'));
    });

    req.on('error', (err) => {
      reject(err);
    });

    req.end();
  });
}

// Check for updates against GitHub Releases
export async function checkForUpdates(): Promise<CheckUpdateResult> {
  const currentVersion = app.getVersion() || '0.1.0';

  try {
    const releases = await fetchGitHubReleases();

    if (!releases || releases.length === 0) {
      return {
        success: true,
        updateAvailable: false,
        currentVersion,
        message: 'Your system is running the latest version.'
      };
    }

    // Filter valid non-draft releases
    const validReleases = releases.filter((r: any) => !r.draft);
    if (validReleases.length === 0) {
      return {
        success: true,
        updateAvailable: false,
        currentVersion,
        message: 'Your system is running the latest version.'
      };
    }

    // Sort to get newest release by semver
    validReleases.sort((a: any, b: any) => semverCompare(b.tag_name, a.tag_name));
    const latestRelease = validReleases[0];
    const latestTag = (latestRelease.tag_name || '').replace(/^v/i, '').trim();

    // Compare with current version
    if (semverCompare(latestTag, currentVersion) > 0) {
      // Find installer asset (.exe)
      const assets = Array.isArray(latestRelease.assets) ? latestRelease.assets : [];
      const exeAsset = assets.find((a: any) => (a.name || '').toLowerCase().endsWith('.exe'));

      if (exeAsset) {
        const updateInfo: UpdateInfo = {
          version: latestTag,
          releaseName: latestRelease.name || `Version ${latestTag}`,
          releaseNotes: latestRelease.body || 'This update brings general performance enhancements, bug fixes, and stability improvements.',
          publishedAt: latestRelease.published_at || new Date().toISOString(),
          downloadUrl: exeAsset.browser_download_url,
          fileSize: exeAsset.size || 0,
          fileName: exeAsset.name || `LunaPOS-Setup-${latestTag}.exe`
        };

        return {
          success: true,
          updateAvailable: true,
          currentVersion,
          updateInfo,
          message: `Update v${latestTag} is available!`
        };
      }
    }

    return {
      success: true,
      updateAvailable: false,
      currentVersion,
      message: 'Your system is running the latest version.'
    };
  } catch (err: any) {
    console.warn('[AutoUpdater] Update check failed:', err?.message || 'Network error');
    return {
      success: false,
      updateAvailable: false,
      currentVersion,
      message: 'Unable to connect to update service. Please check your internet connection.'
    };
  }
}

// Download file following HTTP redirects with resumable Range support
function downloadWithRedirects(
  targetUrl: string, 
  destPath: string, 
  onProgress: (percent: number, downloadedBytes: number, totalBytes: number, speedMBs: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const partPath = destPath + '.part';
    let fileStream: fs.WriteStream | null = null;
    let inactivityTimer: NodeJS.Timeout | null = null;

    // Check if partial download already exists from previous attempt
    let existingBytes = 0;
    if (fs.existsSync(partPath)) {
      try {
        existingBytes = fs.statSync(partPath).size;
      } catch {
        existingBytes = 0;
      }
    }

    let downloadedBytes = existingBytes;
    let totalBytes = 0;

    const cleanupTimers = () => {
      if (inactivityTimer) {
        clearTimeout(inactivityTimer);
        inactivityTimer = null;
      }
    };

    const resetInactivity = (activeReq: http.ClientRequest) => {
      cleanupTimers();
      // Timeout only if connection completely stalls (no data chunks received for 60 seconds)
      inactivityTimer = setTimeout(() => {
        console.warn('[AutoUpdater] Connection stalled (no packets for 60s), aborting active socket');
        activeReq.destroy(new Error('Connection stalled. Please retry to resume from current progress.'));
      }, 60000);
    };

    function get(currentUrl: string, maxRedirects = 6) {
      if (maxRedirects <= 0) {
        cleanupTimers();
        return reject(new Error('Too many redirects while downloading update'));
      }

      const parsedUrl = new URL(currentUrl);
      const isHttps = parsedUrl.protocol === 'https:';
      const client = isHttps ? https : http;

      const headers: Record<string, string> = {
        'User-Agent': 'LunaPOS-Desktop-Client'
      };

      // Request partial content if we already have partial bytes
      if (existingBytes > 0) {
        headers['Range'] = `bytes=${existingBytes}-`;
      }

      const req = client.get(currentUrl, { headers }, (res) => {
        // Handle Redirects (301, 302, 303, 307, 308)
        if (res.statusCode && [301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          cleanupTimers();
          res.resume(); // Consume response to free memory
          const nextUrl = new URL(res.headers.location, currentUrl).href;
          return get(nextUrl, maxRedirects - 1);
        }

        const isPartial = res.statusCode === 206;
        const isOk = res.statusCode === 200;

        if (!isPartial && !isOk) {
          cleanupTimers();
          res.resume();
          return reject(new Error(`Update download failed with status ${res.statusCode}`));
        }

        if (isPartial) {
          // Resuming previous partial download
          const chunkLen = parseInt(res.headers['content-length'] || '0', 10);
          totalBytes = existingBytes + chunkLen;
          downloadedBytes = existingBytes;
          fileStream = fs.createWriteStream(partPath, { flags: 'a' });
        } else {
          // Fresh download or server doesn't support Range
          totalBytes = parseInt(res.headers['content-length'] || '0', 10);
          downloadedBytes = 0;
          existingBytes = 0;
          fileStream = fs.createWriteStream(partPath, { flags: 'w' });
        }

        resetInactivity(req);

        let lastReportTime = Date.now();
        let lastReportBytes = downloadedBytes;

        res.on('data', (chunk) => {
          resetInactivity(req);
          downloadedBytes += chunk.length;
          fileStream?.write(chunk);

          const now = Date.now();
          if (now - lastReportTime >= 200) {
            const timeDiff = (now - lastReportTime) / 1000;
            const bytesDiff = downloadedBytes - lastReportBytes;
            const speedMBs = timeDiff > 0 ? (bytesDiff / (1024 * 1024)) / timeDiff : 0;
            const percent = totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : 0;

            onProgress(percent, downloadedBytes, totalBytes, Number(speedMBs.toFixed(2)));
            lastReportTime = now;
            lastReportBytes = downloadedBytes;
          }
        });

        res.on('end', () => {
          cleanupTimers();
          fileStream?.end(() => {
            try {
              if (fs.existsSync(destPath)) {
                try { fs.unlinkSync(destPath); } catch {}
              }
              fs.renameSync(partPath, destPath);
            } catch (err) {
              console.error('[AutoUpdater] Failed to finalize update file:', err);
            }
            onProgress(100, totalBytes || downloadedBytes, totalBytes || downloadedBytes, 0);
            resolve(destPath);
          });
        });

        res.on('error', (err) => {
          cleanupTimers();
          fileStream?.close();
          // Keep partPath so user can resume without data loss!
          reject(err);
        });
      });

      req.on('error', (err) => {
        cleanupTimers();
        fileStream?.close();
        // Keep partPath so user can resume without data loss!
        reject(err);
      });

      resetInactivity(req);
    }

    get(targetUrl);
  });
}

// Download and trigger installation with smooth in-app animation
export async function downloadAndInstall(
  updateInfo: UpdateInfo, 
  window: BrowserWindow
): Promise<{ success: boolean; message: string }> {
  try {
    const tempDir = app.getPath('temp');
    const installerPath = path.join(tempDir, `LunaPOS_Setup_${updateInfo.version}.exe`);

    // Download update file with automatic resuming
    await downloadWithRedirects(
      updateInfo.downloadUrl,
      installerPath,
      (percent, downloaded, total, speed) => {
        const downloadedMB = Number((downloaded / (1024 * 1024)).toFixed(1));
        const totalMB = Number((total / (1024 * 1024)).toFixed(1));

        window.webContents.send('update-download-progress', {
          percent,
          downloadedMB,
          totalMB,
          speedMBs: speed
        });
      }
    );

    // Notify download completed
    window.webContents.send('update-download-complete', {
      version: updateInfo.version,
      installerPath
    });

    // Allow the in-app installation animation to run for 2 seconds before launching installer
    setTimeout(() => {
      try {
        console.log('[AutoUpdater] Executing installer:', installerPath);
        
        // Spawn installer detached so it updates even after the current app quits
        const child = spawn(installerPath, ['/S', '--updated'], {
          detached: true,
          stdio: 'ignore'
        });
        child.unref();

        // Gracefully quit app to allow the installer to replace files smoothly
        setTimeout(() => {
          app.quit();
        }, 1500);
      } catch (err: any) {
        console.error('[AutoUpdater] Failed to run installer:', err);
        window.webContents.send('update-error', {
          message: 'Could not launch the installer package. Please restart the app and try again.'
        });
      }
    }, 2000);

    return {
      success: true,
      message: 'Update downloaded successfully. Applying changes...'
    };
  } catch (err: any) {
    console.warn('[AutoUpdater] Download failed:', err?.message || 'Download error');
    window.webContents.send('update-error', {
      message: 'Download could not be completed. Please check your internet connection and try again.'
    });
    return {
      success: false,
      message: 'Download failed. Please check your connection and try again.'
    };
  }
}

// Initialize Auto Updater IPC handlers and periodic background checking
export function setupAutoUpdater(mainWindow: BrowserWindow) {
  // Check for updates manually from Settings or anywhere
  ipcMain.handle('check-for-updates', async () => {
    return await checkForUpdates();
  });

  // Download and install update
  ipcMain.handle('download-and-install-update', async (_, updateInfo: UpdateInfo) => {
    return await downloadAndInstall(updateInfo, mainWindow);
  });

  // Get current version
  ipcMain.handle('get-app-version', () => {
    return app.getVersion() || '0.1.0';
  });

  // Background check at startup (5 seconds after app starts)
  setTimeout(async () => {
    try {
      const result = await checkForUpdates();
      if (result.success && result.updateAvailable && result.updateInfo) {
        console.log('[AutoUpdater] Background check found new update:', result.updateInfo.version);
        mainWindow.webContents.send('update-available', result.updateInfo);
      }
    } catch {}
  }, 5000);

  // Periodic background check every 2 hours
  setInterval(async () => {
    try {
      const result = await checkForUpdates();
      if (result.success && result.updateAvailable && result.updateInfo) {
        mainWindow.webContents.send('update-available', result.updateInfo);
      }
    } catch {}
  }, 2 * 60 * 60 * 1000);
}
