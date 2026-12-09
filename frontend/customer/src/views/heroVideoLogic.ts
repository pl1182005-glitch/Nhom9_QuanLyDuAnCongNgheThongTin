export const HERO_VIDEO_SRC = '/duong-dua/rb22.mp4';

/**
 * Environment flags controlling whether the homepage hero video should mount,
 * play automatically, or yield to reduced motion and static fallbacks.
 */
export interface HeroVideoPlaybackEnv {
  reducedMotion: boolean;
  videoFailed: boolean;
  inViewport: boolean;
  documentHidden: boolean;
  userPaused: boolean;
  hasEnded: boolean;
}

/**
 * Returns true only when motion preferences allow video playback and the media
 * asset has not failed, ensuring zero video requests under reduced motion.
 */
export function shouldMountHeroVideo(reducedMotion: boolean, videoFailed: boolean): boolean {
  return !reducedMotion && !videoFailed;
}

/**
 * Determines whether the persistent hero background video should actively play.
 * Ended videos stay stopped on the final frame until the visitor replays or enables Auto.
 */
export function shouldPlayHeroVideo(env: HeroVideoPlaybackEnv): boolean {
  return (
    !env.reducedMotion &&
    !env.videoFailed &&
    env.inViewport &&
    !env.documentHidden &&
    !env.userPaused &&
    !env.hasEnded
  );
}

/**
 * Controls are shown whenever the hero video is enabled, including when
 * the browser blocks unmuted resume so the visitor can explicitly press Play.
 */
export function shouldShowHeroVideoControls(env: Pick<HeroVideoPlaybackEnv, 'reducedMotion' | 'videoFailed'>): boolean {
  return !env.reducedMotion && !env.videoFailed;
}

export interface HeroMediaButtonMeta {
  ariaLabel: string;
  title: string;
  pressed: boolean;
}

export type HeroPlayButtonMode = 'playing' | 'paused' | 'ended';

export interface HeroPlayButtonMeta extends HeroMediaButtonMeta {
  mode: HeroPlayButtonMode;
  label?: string;
}

/**
 * Accessible labels and toggle state for the hero video speaker button.
 */
export function getHeroMuteButtonMeta(isMuted: boolean): HeroMediaButtonMeta {
  if (isMuted) {
    return {
      ariaLabel: 'Bật âm thanh video nền',
      title: 'Bật âm thanh video nền',
      pressed: false,
    };
  }
  return {
    ariaLabel: 'Tắt âm thanh video nền',
    title: 'Tắt âm thanh video nền',
    pressed: true,
  };
}

/**
 * Accessible labels and toggle state for the hero video play/pause/replay button.
 */
export function getHeroPlayButtonMeta(isPlaying: boolean, hasEnded = false): HeroPlayButtonMeta {
  if (isPlaying) {
    return {
      mode: 'playing',
      ariaLabel: 'Tạm dừng video nền',
      title: 'Tạm dừng video nền',
      pressed: false,
    };
  }
  if (hasEnded) {
    return {
      mode: 'ended',
      label: 'Phát lại',
      ariaLabel: 'Phát lại',
      title: 'Phát lại',
      pressed: false,
    };
  }
  return {
    mode: 'paused',
    ariaLabel: 'Phát video nền',
    title: 'Phát video nền',
    pressed: true,
  };
}

/**
 * Accessible labels and toggle state for the hero video Auto loop button.
 */
export function getHeroAutoButtonMeta(autoLoop: boolean): HeroMediaButtonMeta {
  return {
    ariaLabel: 'Auto — Lặp video nền',
    title: 'Lặp video nền',
    pressed: autoLoop,
  };
}

/**
 * Enabling Auto while the video is stopped at the end immediately restarts from 0s.
 */
export function shouldRestartOnAutoEnable(hasEnded: boolean, mediaEnded = false): boolean {
  return hasEnded || mediaEnded;
}

/**
 * Pressing Play after the video ended restarts from 0s; resuming from pause keeps current position.
 */
export function shouldRestartFromZeroOnPlayToggle(hasEnded: boolean, mediaEnded = false): boolean {
  return hasEnded || mediaEnded;
}
