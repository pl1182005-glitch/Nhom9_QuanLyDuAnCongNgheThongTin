import { describe, expect, it } from 'vitest';
import {
  HERO_VIDEO_SRC,
  getHeroAutoButtonMeta,
  getHeroMuteButtonMeta,
  getHeroPlayButtonMeta,
  shouldMountHeroVideo,
  shouldPlayHeroVideo,
  shouldRestartFromZeroOnPlayToggle,
  shouldRestartOnAutoEnable,
  shouldShowHeroVideoControls,
  type HeroVideoPlaybackEnv,
} from './heroVideoLogic';

const activeEnv: HeroVideoPlaybackEnv = {
  reducedMotion: false,
  videoFailed: false,
  inViewport: true,
  documentHidden: false,
  userPaused: false,
  hasEnded: false,
};

describe('heroVideoLogic', () => {
  it('points to the untouched public rb22 asset', () => {
    expect(HERO_VIDEO_SRC).toBe('/duong-dua/rb22.mp4');
  });

  it('mounts video only when reduced motion is off and video has not failed', () => {
    expect(shouldMountHeroVideo(false, false)).toBe(true);
    expect(shouldMountHeroVideo(true, false)).toBe(false);
    expect(shouldMountHeroVideo(false, true)).toBe(false);
    expect(shouldMountHeroVideo(true, true)).toBe(false);
  });

  it('plays automatically when hero is visible and user has not paused or finished the pass', () => {
    expect(shouldPlayHeroVideo(activeEnv)).toBe(true);
  });

  it('pauses when hero leaves viewport, tab hides, user pauses, pass ended, reduced motion is active, or video failed', () => {
    expect(shouldPlayHeroVideo({ ...activeEnv, inViewport: false })).toBe(false);
    expect(shouldPlayHeroVideo({ ...activeEnv, documentHidden: true })).toBe(false);
    expect(shouldPlayHeroVideo({ ...activeEnv, userPaused: true })).toBe(false);
    expect(shouldPlayHeroVideo({ ...activeEnv, hasEnded: true })).toBe(false);
    expect(shouldPlayHeroVideo({ ...activeEnv, reducedMotion: true })).toBe(false);
    expect(shouldPlayHeroVideo({ ...activeEnv, videoFailed: true })).toBe(false);
  });

  it('does not auto-resume after viewport or tab transitions when userPaused or hasEnded is true', () => {
    const pausedEnv = { ...activeEnv, userPaused: true };
    expect(shouldPlayHeroVideo(pausedEnv)).toBe(false);
    expect(shouldPlayHeroVideo({ ...pausedEnv, inViewport: true, documentHidden: false })).toBe(false);

    const endedEnv = { ...activeEnv, hasEnded: true, userPaused: false };
    expect(shouldPlayHeroVideo(endedEnv)).toBe(false);
    expect(shouldPlayHeroVideo({ ...endedEnv, inViewport: true, documentHidden: false })).toBe(false);
  });

  it('shows controls whenever hero video is enabled', () => {
    expect(shouldShowHeroVideoControls({ reducedMotion: false, videoFailed: false })).toBe(true);
    expect(shouldShowHeroVideoControls({ reducedMotion: true, videoFailed: false })).toBe(false);
    expect(shouldShowHeroVideoControls({ reducedMotion: false, videoFailed: true })).toBe(false);
  });

  it('returns exact accessible Vietnamese labels and pressed state for mute, play/replay, and auto buttons', () => {
    expect(getHeroMuteButtonMeta(true)).toEqual({
      ariaLabel: 'Bật âm thanh video nền',
      title: 'Bật âm thanh video nền',
      pressed: false,
    });
    expect(getHeroMuteButtonMeta(false)).toEqual({
      ariaLabel: 'Tắt âm thanh video nền',
      title: 'Tắt âm thanh video nền',
      pressed: true,
    });

    expect(getHeroPlayButtonMeta(true, false)).toEqual({
      mode: 'playing',
      ariaLabel: 'Tạm dừng video nền',
      title: 'Tạm dừng video nền',
      pressed: false,
    });
    expect(getHeroPlayButtonMeta(false, false)).toEqual({
      mode: 'paused',
      ariaLabel: 'Phát video nền',
      title: 'Phát video nền',
      pressed: true,
    });
    expect(getHeroPlayButtonMeta(false, true)).toEqual({
      mode: 'ended',
      label: 'Phát lại',
      ariaLabel: 'Phát lại',
      title: 'Phát lại',
      pressed: false,
    });

    expect(getHeroAutoButtonMeta(false)).toEqual({
      ariaLabel: 'Auto — Lặp video nền',
      title: 'Lặp video nền',
      pressed: false,
    });
    expect(getHeroAutoButtonMeta(true)).toEqual({
      ariaLabel: 'Auto — Lặp video nền',
      title: 'Lặp video nền',
      pressed: true,
    });
  });

  it('restarts from zero only when video has ended (either via state or DOM mediaEnded)', () => {
    expect(shouldRestartOnAutoEnable(false, false)).toBe(false);
    expect(shouldRestartOnAutoEnable(true, false)).toBe(true);
    expect(shouldRestartOnAutoEnable(false, true)).toBe(true);

    expect(shouldRestartFromZeroOnPlayToggle(false, false)).toBe(false);
    expect(shouldRestartFromZeroOnPlayToggle(true, false)).toBe(true);
    expect(shouldRestartFromZeroOnPlayToggle(false, true)).toBe(true);
  });
});
