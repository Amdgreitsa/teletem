class TelegramReachTheme {
  video = null;
  fullscreenPoster = null;
  fullscreenContent = null;
  settings = null;
  settingsUpdateInterval = null;

  get player() {
    return window.sonataState;
  }

  get audioPlayerState() {
    return this.player?.playerState;
  }

  get status() {
    return this.audioPlayerState?.status?.value;
  }

  get meta() {
    return this.player?.queueState?.currentEntity?.value?.entity?.entityData?.meta;
  }

  get videoUrl() {
    return this.meta?.backgroundVideoUri ?? null;
  }

  constructor() {
    this.main();
  }

  queryFirst(selectors, root = document) {
    for (const selector of selectors) {
      const found = root.querySelector(selector);
      if (found) return found;
    }
    return null;
  }

  defaultSettings() {
    return {
      settingsUpdateIntervalEnabled: { value: false, default: false },
      settingsUpdateInterval: { value: 5, default: 5 },
      playerVisibility: { value: 1, default: 1 },
      playerBackgroundEnabled: { value: true, default: false },
      playerBackgroundOpacity: { value: 25, default: 25 },
      playerBackgroundColor: { value: "#123456", default: "#123456" },
      playerBackgroundBackdrop: {
        playerBackgroundBackdropValue: { value: "none", default: "none" },
      },
      videoBrightness: { value: 100, default: 100 },
      videoLyricsBrightness: { value: 50, default: 50 },
      videoBackdrop: {
        videoBackdropValue: { value: "", default: "" },
      },
    };
  }

  async main() {
    this.settings = this.defaultSettings();
    await this.refreshSettings();

    const observer = new MutationObserver((mutationsList) => {
      for (const mutation of mutationsList) {
        if (mutation.type !== "childList") continue;

        mutation.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;

          if (
            node.matches?.('[data-test-id="FULLSCREEN_PLAYER_MODAL"]') ||
            node.querySelector?.('[data-test-id="FULLSCREEN_PLAYER_MODAL"]')
          ) {
            this.loadVideo();
            return;
          }

          if (
            node.matches?.('[class*="additionalContent"]') ||
            node.querySelector?.('[class*="additionalContent"]')
          ) {
            this.setVideoFilter(this.settings.videoLyricsBrightness.value);
          }
        });

        mutation.removedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches?.('[class*="additionalContent"]')) {
            this.setVideoFilter(this.settings.videoBrightness.value);
          }
        });
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
    this.waitForPlayerStateEvent();
    this.loadVideo();

    this.applySettingsInterval();
  }

  applySettingsInterval() {
    clearInterval(this.settingsUpdateInterval);
    if (!this.settings.settingsUpdateIntervalEnabled.value) return;

    const interval = Number(this.settings.settingsUpdateInterval.value);
    if (!Number.isFinite(interval) || interval <= 0) return;

    this.settingsUpdateInterval = setInterval(async () => {
      await this.refreshSettings();
      this.applySettings();
    }, interval * 1000);
  }

  waitForPlayerStateEvent() {
    if (!this.audioPlayerState?.event) {
      setTimeout(() => this.waitForPlayerStateEvent(), 500);
      return;
    }

    this.audioPlayerState.event.onChange((event) => {
      switch (event) {
        case "audio-paused":
        case "audio-ended":
        case "audio-end":
        case "Paused":
        case "Ended":
          this.pauseVideo();
          break;
        case "audio-resumed":
        case "Resumed":
          this.playVideo();
          break;
        case "audio-canplay":
        case "Playing":
          this.loadVideo();
          break;
      }
    });
  }

  findFullscreenParts() {
    const modal = document.querySelector('[data-test-id="FULLSCREEN_PLAYER_MODAL"]');
    if (!modal) return null;

    const root =
      this.queryFirst([
        '.FullscreenPlayerDesktopContent_root__tKNGK',
        '[class*="FullscreenPlayerDesktopContent_root"]',
      ], modal) ?? modal;

    const poster = this.queryFirst([
      '.FullscreenPlayerDesktopPoster_root__d__YD',
      '[class*="FullscreenPlayerDesktopPoster_root"]',
      '[class*="Poster_root"]',
    ], root);

    const content = this.queryFirst([
      '.FullscreenPlayerDesktopContent_fullscreenContent__Nvety',
      '[class*="FullscreenPlayerDesktopContent_fullscreenContent"]',
      '[class*="fullscreenContent"]',
    ], root);

    return { root, poster, content };
  }

  loadVideo() {
    if (!this.videoUrl) {
      this.removeVideo();
      return;
    }

    const parts = this.findFullscreenParts();
    if (!parts) return;

    this.fullscreenPoster = parts.poster;
    this.fullscreenContent = parts.content;

    const existing = parts.root.querySelector('.reachVideoCover_backgroundVideo');
    const mustReplace = !existing || (existing.src && existing.src !== this.videoUrl);

    if (mustReplace) {
      if (existing) existing.remove();
      this.video = this.createVideoBackground(this.videoUrl, parts.root);
      parts.root.appendChild(this.video);
    } else {
      this.video = existing;
    }

    if (this.status === "paused") this.pauseVideo();
    else this.playVideo();
  }

  removeVideo() {
    if (this.video) {
      this.pauseVideo();
      this.video.remove();
    }
    this.video = null;
    this.fullscreenContent = null;
    this.fullscreenPoster = null;
  }

  pauseVideo() {
    if (this.video) {
      this.video.classList.add('reachVideoCover_backgroundVideo--paused');
      this.video.pause();
    }

    if (this.fullscreenPoster) {
      this.fullscreenPoster.classList.remove('reachVideoCover_FullscreenPlayerDesktopPoster_hidden');
    }

    if (this.fullscreenContent && this.settings.playerBackgroundEnabled.value) {
      this.fullscreenContent.style.background = null;
      this.fullscreenContent.style.backdropFilter = null;
    }
  }

  setVideoFilter(brightness) {
    if (!this.video) return;
    const backdrop = this.settings.videoBackdrop.videoBackdropValue.value || "";
    this.video.style.filter = `brightness(${brightness}%) ${backdrop}`.trim();
  }

  playVideo() {
    if (this.video) {
      this.video.classList.remove('reachVideoCover_backgroundVideo--paused');
      this.video.play().catch(() => {});

      const additionalOpened = Boolean(document.querySelector('[class*="additionalContent"]'));
      this.setVideoFilter(
        additionalOpened
          ? this.settings.videoLyricsBrightness.value
          : this.settings.videoBrightness.value
      );
    }

    if (this.fullscreenPoster) {
      if (Number(this.settings.playerVisibility.value) >= 2) {
        this.fullscreenPoster.classList.add('reachVideoCover_FullscreenPlayerDesktopPoster_hidden');
      } else {
        this.fullscreenPoster.classList.remove('reachVideoCover_FullscreenPlayerDesktopPoster_hidden');
      }
    }

    if (!this.fullscreenContent) return;

    if (!this.settings.playerBackgroundEnabled.value) {
      this.fullscreenContent.style.background = null;
      this.fullscreenContent.style.backdropFilter = null;
      return;
    }

    const sourceColor =
      this.settings.playerBackgroundColor.value === '#123456'
        ? this.meta?.derivedColors?.accent ?? '#123456'
        : this.settings.playerBackgroundColor.value;

    const alphaHex = Math.floor((Number(this.settings.playerBackgroundOpacity.value) / 100) * 255)
      .toString(16)
      .padStart(2, '0');

    this.fullscreenContent.style.backgroundColor = this.hexToRgba(`${sourceColor}${alphaHex}`);
    this.fullscreenContent.style.backdropFilter =
      this.settings.playerBackgroundBackdrop.playerBackgroundBackdropValue.value;
  }

  hexToRgba(hex) {
    let normalized = String(hex).replace(/^#/, '');

    if (normalized.length === 3 || normalized.length === 4) {
      normalized = normalized
        .split('')
        .map((c) => c + c)
        .join('');
    }

    if (normalized.length !== 6 && normalized.length !== 8) {
      throw new Error('Неверный формат hex цвета');
    }

    const r = parseInt(normalized.slice(0, 2), 16);
    const g = parseInt(normalized.slice(2, 4), 16);
    const b = parseInt(normalized.slice(4, 6), 16);
    const a = normalized.length === 8 ? +(parseInt(normalized.slice(6, 8), 16) / 255).toFixed(3) : 1;

    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  createVideoBackground(url, fullscreenRoot) {
    const video = document.createElement('video');

    video.src = url;
    video.autoplay = true;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.style.opacity = 0;
    video.classList.add('reachVideoCover_backgroundVideo');

    video.addEventListener('loadstart', () => {
      fullscreenRoot.classList.add('reachVideoCover_background--loading');
    });

    video.addEventListener('canplaythrough', () => {
      video.style.opacity = null;
      fullscreenRoot.classList.remove('reachVideoCover_background--loading');
    });

    return video;
  }

  async refreshSettings() {
    const loaded = await this.getSettings();
    if (!loaded) return;
    this.settings = { ...this.defaultSettings(), ...loaded };
  }

  async getSettings() {
    try {
      const response = await fetch(`http://localhost:2007/get_handle?name=${this.constructor.name}`);
      if (!response.ok) throw new Error(`Ошибка сети: ${response.status}`);

      const { data } = await response.json();
      if (!data?.sections) return null;
      return this.transformJSON(data);
    } catch (error) {
      console.warn('[TelegramReachTheme] Не удалось загрузить настройки:', error);
      return null;
    }
  }

  transformJSON(data) {
    const result = {};

    data.sections.forEach((section) => {
      section.items.forEach((item) => {
        if (item.type === 'text' && item.buttons) {
          result[item.id] = {};
          item.buttons.forEach((button) => {
            result[item.id][button.id] = {
              value: button.text,
              default: button.defaultParameter,
            };
          });
          return;
        }

        const value =
          item.bool ?? item.input ?? item.selected ?? item.value ?? item.filePath ?? item.defaultParameter;

        result[item.id] = {
          value,
          default: item.defaultParameter,
        };
      });
    });

    return result;
  }

  applySettings() {
    if (!this.settings) return;

    if (this.status === 'paused') this.pauseVideo();
    else this.playVideo();

    this.applySettingsInterval();
  }
}

new TelegramReachTheme();
