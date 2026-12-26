import type { SourceManifest, TwinProject } from "../types/twin";

/** The shipped GPU outputs belong to the exact committed Sadang snapshot.
 * A newly generated/returned twin can share its project ID without that evidence.
 */
export function hasArchivedSadangEvidence(
  twin: TwinProject,
  manifest: SourceManifest,
  sampleTwin: TwinProject,
  sampleManifest: SourceManifest
): boolean {
  return twin === sampleTwin && manifest === sampleManifest;
}

/** Static Pages has no same-origin agent API or live NVIDIA servers. */
export function getNvidiaLiveUrl(
  location: { search: string; hostname: string; protocol: string },
  env: Record<string, string | undefined>,
  staticDemo: boolean
): string | null {
  const params = new URLSearchParams(location.search);
  const configuredHost = params.get("nvidiaViewerHost") || env.VITE_NVIDIA_VIEWER_HOST;
  const configuredServer = params.get("nvidiaServer") || env.VITE_NVIDIA_STREAM_SERVER;
  if (staticDemo && (!configuredHost || !configuredServer)) return null;
  const viewerHost = configuredHost || location.hostname || "localhost";
  const viewerPort = params.get("nvidiaViewerPort") || env.VITE_NVIDIA_VIEWER_PORT || "5191";
  const server = configuredServer || location.hostname || "127.0.0.1";
  try {
    const url = new URL(`${location.protocol}//${viewerHost}:${viewerPort}/`);
    url.searchParams.set("server", server);
    url.searchParams.set("signalingport", params.get("nvidiaSignalingPort") || env.VITE_NVIDIA_SIGNALING_PORT || "49100");
    url.searchParams.set("streamport", params.get("nvidiaStreamPort") || env.VITE_NVIDIA_STREAM_PORT || "49101");
    url.searchParams.set("healthport", params.get("nvidiaHealthPort") || env.VITE_NVIDIA_HEALTH_PORT || "18081");
    url.searchParams.set("autoconnect", "1");
    return url.toString();
  } catch {
    return null;
  }
}
