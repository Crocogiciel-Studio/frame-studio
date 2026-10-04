// editing-os/lib/platforms.mjs
//
// Target-platform presets for new projects. Nothing in the codebase provided
// this before: lib/media-info.mjs only DERIVES vertical/horizontal/square from
// an already-rendered file, with no notion of a named platform. This is the
// table the Brand Kit onboarding and project creation pick from.

export const PLATFORM_PRESETS = [
  { id: 'youtube-long', label: 'YouTube (long-form)', width: 1920, height: 1080, fps: 30 },
  { id: 'youtube-shorts', label: 'YouTube Shorts', width: 1080, height: 1920, fps: 30 },
  { id: 'tiktok', label: 'TikTok', width: 1080, height: 1920, fps: 30 },
  { id: 'instagram-reels', label: 'Instagram Reels', width: 1080, height: 1920, fps: 30 },
  { id: 'instagram-feed', label: 'Instagram Feed', width: 1080, height: 1080, fps: 30 },
];

export function platformById(id) {
  return PLATFORM_PRESETS.find((p) => p.id === id) || null;
}
