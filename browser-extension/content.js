// MusicXO Study Mode Companion — YouTube Watch Content Script
// Observes only actual HTML5 video playback on youtube.com (ignoring YT Music and paused open tabs).

(() => {
  if (window.location.hostname === 'music.youtube.com') return;

  let trackedVideo = null;
  let lastReportedKey = '';
  let heartbeatTimer = null;

  function extractVideoId() {
    try {
      const url = new URL(window.location.href);
      if (url.pathname === '/watch') {
        return url.searchParams.get('v') || '';
      }
      if (url.pathname.startsWith('/live/')) {
        return url.pathname.split('/')[2] || '';
      }
    } catch {}
    return '';
  }

  function findMainVideo() {
    return (
      document.querySelector('video.video-stream.html5-main-video') ||
      document.querySelector('#movie_player video') ||
      document.querySelector('video')
    );
  }

  function getTitleAndChannel() {
    const titleEl =
      document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
      document.querySelector('#title h1 yt-formatted-string');
    const channelEl =
      document.querySelector('#owner #channel-name yt-formatted-string a') ||
      document.querySelector('ytd-channel-name #text a');
    const docTitle = document.title.replace(/\s*-\s*YouTube\s*$/i, '').replace(/^\(\d+\)\s*/, '').trim();
    return {
      title: (titleEl?.textContent || docTitle || '').trim(),
      channel: (channelEl?.textContent || '').trim(),
    };
  }

  function sendState(explicitEvent) {
    const videoId = extractVideoId();
    const video = findMainVideo();

    if (!videoId || !video) {
      if (lastReportedKey !== 'idle') {
        lastReportedKey = 'idle';
        try {
          chrome.runtime.sendMessage({ type: 'study-mode-tab-idle' });
        } catch {}
      }
      return;
    }

    let state = 'paused';
    if (explicitEvent === 'ended' || video.ended) {
      state = 'ended';
    } else if (
      !video.paused &&
      !video.ended &&
      video.readyState >= 2 &&
      !video.muted
    ) {
      state = 'playing';
    }

    const { title, channel } = getTitleAndChannel();
    const key = `${videoId}|${state}|${title}`;
    if (!explicitEvent && key === lastReportedKey && state !== 'playing') {
      return;
    }
    lastReportedKey = key;

    try {
      chrome.runtime.sendMessage({
        type: 'study-mode-video-state',
        payload: {
          videoId,
          url: window.location.href,
          title,
          channel,
          state,
          currentTime: Number.isFinite(video.currentTime) ? video.currentTime : 0,
          duration: Number.isFinite(video.duration) ? video.duration : 0,
          ts: Date.now(),
        },
      });
    } catch {}
  }

  function attachVideo(video) {
    if (!video || trackedVideo === video) return;
    if (trackedVideo) {
      trackedVideo.removeEventListener('playing', onPlaying);
      trackedVideo.removeEventListener('pause', onPause);
      trackedVideo.removeEventListener('ended', onEnded);
      trackedVideo.removeEventListener('volumechange', onVolumeChange);
    }
    trackedVideo = video;
    video.addEventListener('playing', onPlaying);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);
    video.addEventListener('volumechange', onVolumeChange);
    sendState();
  }

  function onPlaying() {
    sendState('playing');
  }
  function onPause() {
    sendState('paused');
  }
  function onEnded() {
    sendState('ended');
  }
  function onVolumeChange() {
    sendState();
  }

  const observer = new MutationObserver(() => {
    const v = findMainVideo();
    if (v && v !== trackedVideo) {
      attachVideo(v);
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  window.addEventListener('yt-navigate-finish', () => {
    setTimeout(() => {
      const v = findMainVideo();
      if (v) attachVideo(v);
      sendState();
    }, 250);
  });

  window.addEventListener('beforeunload', () => {
    try {
      chrome.runtime.sendMessage({ type: 'study-mode-tab-idle' });
    } catch {}
  });

  attachVideo(findMainVideo());
  heartbeatTimer = setInterval(() => {
    const v = findMainVideo();
    if (v && !v.paused && !v.ended) {
      sendState();
    }
  }, 2500);
})();
